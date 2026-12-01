#---------------------------------------------------------------------------------
.SUFFIXES:
#---------------------------------------------------------------------------------

DEVKITPRO ?= /opt/devkitpro
DEVKITARM ?= $(DEVKITPRO)/devkitARM
export DEVKITPRO
export DEVKITARM
export PATH := $(DEVKITPRO)/tools/bin:$(DEVKITARM)/bin:$(PATH)

include $(DEVKITARM)/ds_rules

TARGET		:=	hangu-ds
BUILD		:=	build_nds
SOURCES		:=	source source/core source/scenes
DATA		:=
INCLUDES	:=	include
NITRODATA	:=	nitrofiles
GAME_ICON	:=	$(TOPDIR)/icon.bmp

GAME_TITLE		:=	Hangu
GAME_SUBTITLE1	:=	Korean 1A Trainer
GAME_SUBTITLE2	:=	Vocab, 3D & Calendar

ARCH		:=	-march=armv5te -mtune=arm946e-s -mthumb
CFLAGS		:=	-g -Wall -Wextra -O2 -ffunction-sections -fdata-sections $(ARCH) $(INCLUDE) -DARM9
CXXFLAGS	:=	$(CFLAGS) -std=gnu++20 -fno-rtti -fno-exceptions
ASFLAGS		:=	-g $(ARCH)
LDFLAGS		=	-specs=ds_arm9.specs -g $(ARCH) -Wl,-Map,$(notdir $*.map) -Wl,--gc-sections

LIBS		:=	-lfilesystem -lfat -lnds9
LIBDIRS		:=	$(LIBNDS)

ifneq ($(BUILD),$(notdir $(CURDIR)))

export TOPDIR	:=	$(CURDIR)
export OUTPUT	:=	$(CURDIR)/$(TARGET)
export VPATH	:=	$(foreach dir,$(SOURCES),$(CURDIR)/$(dir))
export DEPSDIR	:=	$(CURDIR)/$(BUILD)

ifneq ($(strip $(NITRODATA)),)
	export NITRO_FILES	:=	$(CURDIR)/$(NITRODATA)
endif

CFILES		:=	$(foreach dir,$(SOURCES),$(notdir $(wildcard $(dir)/*.c)))
CPPFILES	:=	$(foreach dir,$(SOURCES),$(notdir $(wildcard $(dir)/*.cpp)))
SFILES		:=	$(foreach dir,$(SOURCES),$(notdir $(wildcard $(dir)/*.s)))

export LD		:=	$(CXX)
export OFILES	:=	$(CPPFILES:.cpp=.o) $(CFILES:.c=.o) $(SFILES:.s=.o)
export INCLUDE	:=	$(foreach dir,$(INCLUDES),-I$(CURDIR)/$(dir)) \
					$(foreach dir,$(LIBDIRS),-I$(dir)/include) \
					-I$(CURDIR)/$(BUILD)
export LIBPATHS	:=	$(foreach dir,$(LIBDIRS),-L$(dir)/lib)

.PHONY: $(BUILD) clean assets

all: $(BUILD)

assets:
	python3 tools/pack_vocab.py --verify
	python3 tools/build_hangul_font.py

$(BUILD):
	@[ -d $@ ] || mkdir -p $@
	@$(MAKE) --no-print-directory -C $(BUILD) -f $(CURDIR)/Makefile

clean:
	@rm -fr $(BUILD) $(TARGET).elf $(TARGET).nds

else

$(OUTPUT).nds	:	$(OUTPUT).elf $(shell find $(TOPDIR)/$(NITRODATA) -type f 2>/dev/null)
$(OUTPUT).elf	:	$(OFILES)

-include $(DEPSDIR)/*.d

endif
