# SPDX-License-Identifier: CC0-1.0
# BlocksDS Makefile for Hangu DS (compatible with Anbernic RG DS DraStic, DeSmuME, melonDS, and real DS/DSi/3DS)

export BLOCKSDS			?= /opt/wonderful/thirdparty/blocksds/core
export BLOCKSDSEXT		?= /opt/wonderful/thirdparty/blocksds/external
export WONDERFUL_TOOLCHAIN	?= /opt/wonderful

NAME		:= hangu-ds
GAME_TITLE	:= Hangu
GAME_SUBTITLE	:= Korean 1A Trainer
GAME_AUTHOR	:= Vocab, 3D & Calendar
GAME_ICON	:= icon.bmp

SOURCEDIRS	:= source
INCLUDEDIRS	:= include
NITROFSDIR	:= nitrofiles

# Use our custom 32-bit ARM7 core (compiled in -marm mode, REG_VCOUNT loop, direct TSC SPI & Main RAM mailbox)
ARM7ELF		:= build/arm7.elf

# Compile and link in 32-bit ARM mode (-marm) to avoid Thumb-1 LDMIA Rn,{...,Rn}
# writeback JIT bugs in older NTR emulators like DraStic (Anbernic RG DS).
CFLAGS		+= -marm
CXXFLAGS	+= -marm -std=gnu++20 -Wextra
LDFLAGS		+= -marm

include $(BLOCKSDS)/sys/default_makefiles/rom_arm9/Makefile

# Force pure NTR (Nintendo DS-only) header with valid alphanumeric gamecode/makercode
# so NTR-only emulators (Anbernic RG DS / DraStic) never trip on DSi/TWL headers or '####'.
NDSTOOL_ARGS	+= -uc 0 -g HNGU 01 "HANGU DS"

.PHONY: arm7_custom assets
arm7_custom:
	@$(MAKE) -f Makefile.arm7 --no-print-directory

$(ARM7ELF): arm7_custom

$(ROM): $(ARM7ELF)

assets:
	python3 tools/pack_vocab.py --verify
	python3 tools/build_hangul_font.py
