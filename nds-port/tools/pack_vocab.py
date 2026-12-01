#!/usr/bin/env python3
"""
Packs public/data/korean_1a_vocabulary_categorized_with_past.csv into a fast,
flat binary format (nitrofiles/data/vocab.bin) for Nintendo DS ARM9, and emits
build/audio_manifest.json listing every Korean phrase to pre-bake into IMA-ADPCM.
"""

from __future__ import annotations

import argparse
import csv
import json
import os
import re
import struct
import sys
from pathlib import Path

MAGIC = b"HNVB"
VERSION = 1

EXTRA_AUDIO_PHRASES = [
    # All 7 weekdays
    "일요일", "월요일", "화요일", "수요일", "목요일", "금요일", "토요일",
    # All 12 months
    "일월", "이월", "삼월", "사월", "오월", "유월", "칠월", "팔월", "구월", "시월", "십일월", "십이월",
    # Number of months (Native + Sino)
    "한 달", "두 달", "세 달", "네 달", "다섯 달", "여섯 달",
    "일곱 달", "여덟 달", "아홉 달", "열 달", "열한 달", "열두 달",
    "일 개월", "이 개월", "삼 개월", "사 개월", "오 개월", "육 개월",
    "칠 개월", "팔 개월", "구 개월", "십 개월", "십일 개월", "십이 개월",
    # Years, relative weeks/months/days, units
    "년", "올해", "작년", "내년", "이천이십사", "이천이십오", "이천이십육", "이천이십칠",
    "이천이십오 년", "이천이십육 년", "이천이십칠 년",
    "지난달", "이번 달", "다음 달", "지난주", "이번 주", "다음 주", "주말",
    "그저께", "그제", "어제", "오늘", "내일", "모레", "며칠", "오늘 며칠이에요?",
    "하루", "이틀", "사흘",
    # Calendar days 1..31
    "일 일", "이 일", "삼 일", "사 일", "오 일", "육 일", "칠 일", "팔 일", "구 일", "십 일",
    "십일 일", "십이 일", "십삼 일", "십사 일", "십오 일", "십육 일", "십칠 일", "십팔 일", "십구 일", "이십 일",
    "이십일 일", "이십이 일", "이십삼 일", "이십사 일", "이십오 일", "이십육 일", "이십칠 일", "이십팔 일", "이십구 일", "삼십 일", "삼십일 일",
    "오월 십오 일", "시월 삼 일",
    # Numbers & Counters Lab phrases
    "물 한 병", "커피 한 잔", "커피 두 잔", "고양이 두 마리", "책 두 권", "사진 세 장",
    "네 시", "스무 살", "열한 시", "열두 시", "학생 다섯 명", "사과 다섯 개",
    "아홉 시", "십오 분", "삼 층", "오 층", "오십 쪽", "천 원", "백 번 버스", "삼백이 호",
    "세 시 십오 분", "아홉 시 십 분", "오후 두 시 삼십 분", "일곱 시 삼십 분이에요.",
    # 3D Prepositions Lab & Grammar examples
    "책이 책상 위에 있어요.", "가방이 의자 밑에 있어요.", "학생이 의자 앞에 있어요.",
    "나무가 집 뒤에 있어요.", "가방이 책상 옆에 있어요.", "책상이 의자 사이에 있어요.",
    "펜이 가방 안에 있어요.", "고양이가 집 밖에 있어요.", "컴퓨터가 오른쪽에 있어요.", "의자가 왼쪽에 있어요.",
    "책이에요.", "친구예요.", "회사원이에요.", "이름은", "맞아요",
    "저는 회사원이에요.", "동생이 아니에요.", "이름이 뭐예요?",
    "책을 읽어요.", "영화를 봐요.", "친구들하고 같이 먹어요.",
    "주말에 회사에 가요.", "집에 있어요.", "도서관에서 책을 읽었어요.",
    "어제 도서관에서 공부했어요.", "안 좋아요.", "운동 안 해요.",
    "여기 앉으세요.", "커피 주세요.", "갔어요.", "왔어요.", "먹었어요.", "마셨어요.",
    "공부했어요.", "운동했어요.",
]


def fnv1a_32(text: str) -> int:
    h = 0x811C9DC5
    for b in text.encode("utf-8"):
        h ^= b
        h = (h * 0x01000193) & 0xFFFFFFFF
    return h


def clean_speech_key(text: str) -> str:
    return re.sub(r"\([^)]*\)", "", text).strip()


def extract_romanization(kor_with_rom: str) -> str:
    m = re.search(r"\[([^\]]+)\]", kor_with_rom)
    return m.group(1).strip() if m else ""


def split_example_sentence(raw: str) -> tuple[str, str]:
    trimmed = raw.strip()
    lo = trimmed.rfind("(")
    lc = trimmed.rfind(")")
    if lo > 0 and lc > lo:
        return trimmed[:lo].strip(), trimmed[lo + 1 : lc].strip()
    return trimmed, ""


def strip_korean_annotations(korean: str) -> str:
    return re.sub(r"\([^)]*\)", "", korean).strip()


def parse_csv(csv_path: Path) -> list[dict[str, str]]:
    entries: list[dict[str, str]] = []
    with csv_path.open("r", encoding="utf-8-sig", newline="") as f:
        reader = csv.DictReader(f)
        for row_idx, row in enumerate(reader, start=1):
            english = (row.get("English") or "").strip()
            kor_rom = (row.get("Korean [Romanization]") or "").strip()
            example_raw = (row.get("Example Sentence") or "").strip()
            present = (row.get("Present Polite Form") or "").strip()
            past = (row.get("Past Polite Form") or "").strip()
            category = (row.get("Category") or "").strip()
            subcategory = (row.get("Subcategory") or "").strip()
            korean = (row.get("Korean without romanization") or "").strip()
            if not korean:
                korean = re.sub(r"\s*\[[^\]]*\]", "", kor_rom).strip()

            # Auto-correct known CSV swap (matching vocab-data.service.ts)
            if korean == "십사" and english.lower() == "four seasons":
                english = "fourteen"
            elif korean == "사계절" and english.lower() == "fourteen":
                english = "four seasons"

            ex_ko, ex_en = split_example_sentence(example_raw)
            rom = extract_romanization(kor_rom)
            base_ko = strip_korean_annotations(korean)

            entries.append(
                {
                    "row": str(row_idx),
                    "id": f"{row_idx}_{korean}_{english}".replace(" ", "_"),
                    "english": english,
                    "korean": korean,
                    "baseKorean": base_ko,
                    "romanization": rom,
                    "presentPolite": present,
                    "pastPolite": past,
                    "exampleKo": ex_ko,
                    "exampleEn": ex_en,
                    "category": category,
                    "subcategory": subcategory,
                }
            )
    return entries


class StringPool:
    def __init__(self) -> None:
        self.buf = bytearray(b"\x00")
        self.offsets: dict[str, int] = {"": 0}

    def intern(self, s: str) -> int:
        if s in self.offsets:
            return self.offsets[s]
        off = len(self.buf)
        self.buf.extend(s.encode("utf-8"))
        self.buf.append(0)
        self.offsets[s] = off
        return off


def build_vocab_binary(entries: list[dict[str, str]], out_bin: Path, manifest_path: Path) -> None:
    pool = StringPool()
    categories: list[str] = []
    subcategories: list[str] = []

    def cat_idx(name: str) -> int:
        if name not in categories:
            categories.append(name)
        return categories.index(name)

    def sub_idx(name: str) -> int:
        if name not in subcategories:
            subcategories.append(name)
        return subcategories.index(name)

    audio_phrases: dict[int, str] = {}

    def register_audio(text: str) -> None:
        clean = clean_speech_key(text)
        if not clean:
            return
        h = fnv1a_32(clean)
        audio_phrases.setdefault(h, clean)

    records_blob = bytearray()
    for e in entries:
        cid = cat_idx(e["category"])
        sid = sub_idx(e["subcategory"])
        id_hash = fnv1a_32(e["id"])

        register_audio(e["baseKorean"] or e["korean"])
        register_audio(e["presentPolite"])
        register_audio(e["pastPolite"])
        register_audio(e["exampleKo"])

        rec = struct.pack(
            "<IHHIIIIIIII",
            id_hash,
            cid,
            sid,
            pool.intern(e["english"]),
            pool.intern(e["korean"]),
            pool.intern(e["baseKorean"]),
            pool.intern(e["romanization"]),
            pool.intern(e["presentPolite"]),
            pool.intern(e["pastPolite"]),
            pool.intern(e["exampleKo"]),
            pool.intern(e["exampleEn"]),
        )
        records_blob.extend(rec)

    for extra in EXTRA_AUDIO_PHRASES:
        register_audio(extra)

    cat_table = bytearray()
    for c in categories:
        cat_table.extend(struct.pack("<I", pool.intern(c)))

    sub_table = bytearray()
    for s in subcategories:
        sub_table.extend(struct.pack("<I", pool.intern(s)))

    # Header: magic(4) version(2) entryCount(2) catCount(2) subCount(2) strPoolSize(4)
    header = struct.pack(
        "<4sHHHHI",
        MAGIC,
        VERSION,
        len(entries),
        len(categories),
        len(subcategories),
        len(pool.buf),
    )

    out_bin.parent.mkdir(parents=True, exist_ok=True)
    with out_bin.open("wb") as f:
        f.write(header)
        f.write(cat_table)
        f.write(sub_table)
        f.write(records_blob)
        f.write(pool.buf)

    manifest_path.parent.mkdir(parents=True, exist_ok=True)
    manifest = [
        {"hash": h, "text": txt}
        for h, txt in sorted(audio_phrases.items(), key=lambda kv: kv[0])
    ]
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")

    print(
        f"[pack_vocab] Wrote {out_bin} ({out_bin.stat().st_size} bytes): "
        f"{len(entries)} entries, {len(categories)} categories, {len(subcategories)} subcategories, "
        f"{len(manifest)} unique audio phrases."
    )


def verify_vocab_binary(bin_path: Path) -> None:
    data = bin_path.read_bytes()
    magic, version, count, cat_count, sub_count, str_size = struct.unpack_from("<4sHHHHI", data, 0)
    assert magic == MAGIC, f"Bad magic: {magic!r}"
    assert version == VERSION, f"Bad version: {version}"
    assert count == 374, f"Expected 374 entries, got {count}"
    expected_len = 16 + cat_count * 4 + sub_count * 4 + count * 40 + str_size
    assert len(data) == expected_len, f"Size mismatch: {len(data)} vs {expected_len}"
    print(f"[pack_vocab] Verified OK: {count} entries, {cat_count} categories, {len(data)} bytes.")


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--verify", action="store_true")
    args = parser.parse_args()

    nds_root = Path(__file__).resolve().parent.parent
    repo_root = nds_root.parent
    csv_path = repo_root / "public" / "data" / "korean_1a_vocabulary_categorized_with_past.csv"
    out_bin = nds_root / "nitrofiles" / "data" / "vocab.bin"
    manifest_path = nds_root / "build" / "audio_manifest.json"

    if not csv_path.exists():
        print(f"ERROR: CSV not found at {csv_path}", file=sys.stderr)
        return 1

    entries = parse_csv(csv_path)
    build_vocab_binary(entries, out_bin, manifest_path)
    if args.verify:
        verify_vocab_binary(out_bin)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
