#!/usr/bin/env python3
"""
Pre-bakes Korean speech audio clips for Nintendo DS into a single indexed
NitroFS archive:
  - nitrofiles/audio/audio_idx.bin
  - nitrofiles/audio/audio.pak

Option B (Natural-Pitch Dual Speed):
  Each phrase is synthesized via edge-tts (ko-KR-SunHiNeural) -> decoded with
  ffmpeg into 16 kHz mono signed 16-bit PCM -> encoded cleanly into native
  Nintendo DS hardware IMA-ADPCM (SoundFormat_ADPCM: 4-byte header + nibbles):
    1) Normal stream (1.0x / 0.94x)
    2) Slow stream (0.68x pitch-preserved via ffmpeg atempo=0.68)
  At runtime on NDS:
    - Normal:     plays Normal stream @ 16000 Hz
    - Slow:       plays Slow stream @ 16000 Hz
    - Ultra Slow: plays Slow stream @ 12800 Hz (0.54x effective speed, clean clarity)

Supports --cache-dir so re-running only synthesizes new phrases, and --max-clips
for quick smoke testing.
"""

from __future__ import annotations

import argparse
import asyncio
import json
import struct
import subprocess
import sys
import tempfile
from pathlib import Path

IDX_MAGIC = b"HNAI"
IDX_VERSION = 1
SAMPLE_RATE = 16000

IMA_STEP_TABLE = [
    7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31,
    34, 37, 41, 45, 50, 55, 60, 66, 73, 80, 88, 97, 107, 118, 130, 143,
    157, 173, 190, 209, 230, 253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658,
    724, 796, 876, 963, 1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024,
    3327, 3660, 4026, 4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630, 9493, 10442, 11487, 12635, 13899,
    15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794, 32767,
]

IMA_INDEX_TABLE = [-1, -1, -1, -1, 2, 4, 6, 8, -1, -1, -1, -1, 2, 4, 6, 8]


def encode_nds_ima_adpcm(pcm_s16le: bytes) -> bytes:
    """Encodes raw signed 16-bit LE mono PCM into native NDS SoundFormat_ADPCM."""
    sample_count = len(pcm_s16le) // 2
    if sample_count < 2:
        return struct.pack("<hBB", 0, 0, 0) + b"\x00\x00\x00\x00"

    samples = struct.unpack(f"<{sample_count}h", pcm_s16le[: sample_count * 2])
    predictor = samples[0]
    step_index = 0

    out = bytearray(struct.pack("<hBB", predictor, step_index, 0))
    nibbles = bytearray()

    for s in samples[1:]:
        step = IMA_STEP_TABLE[step_index]
        diff = s - predictor
        nibble = 0
        if diff < 0:
            nibble = 8
            diff = -diff
        vpdiff = step >> 3
        if diff >= step:
            nibble |= 4
            diff -= step
            vpdiff += step
        step >>= 1
        if diff >= step:
            nibble |= 2
            diff -= step
            vpdiff += step
        step >>= 1
        if diff >= step:
            nibble |= 1
            vpdiff += step

        if nibble & 8:
            predictor -= vpdiff
        else:
            predictor += vpdiff

        if predictor > 32767:
            predictor = 32767
        elif predictor < -32768:
            predictor = -32768

        step_index += IMA_INDEX_TABLE[nibble]
        if step_index < 0:
            step_index = 0
        elif step_index > 88:
            step_index = 88

        nibbles.append(nibble)

    if len(nibbles) & 1:
        nibbles.append(0)

    for i in range(0, len(nibbles), 2):
        out.append(nibbles[i] | (nibbles[i + 1] << 4))

    # Pad to 4-byte boundary for ARM7 DMA alignment
    while len(out) & 3:
        out.append(0)

    return bytes(out)


def mp3_to_nds_adpcm(mp3_path: Path, tempo: float) -> bytes:
    # Trim leading/trailing silence slightly so sequential playback is snappy
    af = f"atempo={tempo:.2f},silenceremove=start_periods=1:start_silence=0.05:start_threshold=-42dB"
    cmd = [
        "ffmpeg", "-v", "error", "-y",
        "-i", str(mp3_path),
        "-af", af,
        "-ac", "1",
        "-ar", str(SAMPLE_RATE),
        "-f", "s16le",
        "pipe:1",
    ]
    res = subprocess.run(cmd, capture_output=True, check=True)
    return encode_nds_ima_adpcm(res.stdout)


async def synth_one_edge_tts(text: str, out_mp3: Path, voice: str, sem: asyncio.Semaphore) -> bool:
    import edge_tts

    if out_mp3.exists() and out_mp3.stat().st_size > 256:
        return True

    async with sem:
        for attempt in range(3):
            try:
                comm = edge_tts.Communicate(text, voice)
                await comm.save(str(out_mp3))
                if out_mp3.exists() and out_mp3.stat().st_size > 256:
                    return True
            except Exception as exc:
                if attempt == 2:
                    print(f"[bake_audio] Failed TTS for '{text}': {exc}", file=sys.stderr)
                await asyncio.sleep(0.5 * (attempt + 1))
    return False


async def synthesize_all(items: list[dict], cache_dir: Path, voice: str, concurrency: int) -> None:
    cache_dir.mkdir(parents=True, exist_ok=True)
    sem = asyncio.Semaphore(concurrency)
    tasks = []
    for item in items:
        h = item["hash"]
        mp3_path = cache_dir / f"{h:08x}.mp3"
        tasks.append(synth_one_edge_tts(item["text"], mp3_path, voice, sem))

    done = 0
    for coro in asyncio.as_completed(tasks):
        await coro
        done += 1
        if done % 100 == 0 or done == len(tasks):
            print(f"[bake_audio] Synthesized {done}/{len(tasks)} clips...")


def pack_audio_archive(items: list[dict], cache_dir: Path, out_dir: Path) -> None:
    out_dir.mkdir(parents=True, exist_ok=True)
    idx_path = out_dir / "audio_idx.bin"
    pak_path = out_dir / "audio.pak"

    records: list[tuple[int, int, int, int, int]] = []
    pak_offset = 0

    with pak_path.open("wb") as pak_f:
        for item in sorted(items, key=lambda x: x["hash"]):
            h = item["hash"]
            mp3_path = cache_dir / f"{h:08x}.mp3"
            if not mp3_path.exists() or mp3_path.stat().st_size <= 256:
                continue

            adpcm_norm = mp3_to_nds_adpcm(mp3_path, tempo=0.95)
            norm_off = pak_offset
            norm_len = len(adpcm_norm)
            pak_f.write(adpcm_norm)
            pak_offset += norm_len

            adpcm_slow = mp3_to_nds_adpcm(mp3_path, tempo=0.68)
            slow_off = pak_offset
            slow_len = len(adpcm_slow)
            pak_f.write(adpcm_slow)
            pak_offset += slow_len

            records.append((h, norm_off, norm_len, slow_off, slow_len))

    with idx_path.open("wb") as idx_f:
        idx_f.write(struct.pack("<4sHHI", IDX_MAGIC, IDX_VERSION, SAMPLE_RATE, len(records)))
        for rec in records:
            idx_f.write(struct.pack("<IIIII", *rec))

    print(
        f"[bake_audio] Packed {len(records)} dual-speed clips -> "
        f"{pak_path} ({pak_path.stat().st_size / (1024 * 1024):.2f} MB), "
        f"{idx_path} ({idx_path.stat().st_size / 1024:.1f} KB)."
    )


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--voice", default="ko-KR-SunHiNeural")
    parser.add_argument("--concurrency", type=int, default=8)
    parser.add_argument("--max-clips", type=int, default=0, help="0 = bake all clips")
    parser.add_argument("--skip-tts", action="store_true", help="Only pack already cached mp3s / empty archive")
    args = parser.parse_args()

    nds_root = Path(__file__).resolve().parent.parent
    manifest_path = nds_root / "build" / "audio_manifest.json"
    cache_dir = nds_root / "build" / "audio_cache"
    out_dir = nds_root / "nitrofiles" / "audio"

    if not manifest_path.exists():
        print("ERROR: Run pack_vocab.py first to create build/audio_manifest.json", file=sys.stderr)
        return 1

    items = json.loads(manifest_path.read_text(encoding="utf-8"))
    if args.max_clips > 0:
        items = items[: args.max_clips]

    if not args.skip_tts:
        try:
            import edge_tts  # noqa: F401
        except ImportError:
            print(
                "edge-tts not installed in this Python. Run via:\n"
                "  uv run --with edge-tts python3 nds-port/tools/bake_audio.py",
                file=sys.stderr,
            )
            return 2
        asyncio.run(synthesize_all(items, cache_dir, args.voice, args.concurrency))

    pack_audio_archive(items, cache_dir, out_dir)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
