#!/usr/bin/make

SHELL := /usr/bin/bash
.SHELLFLAGS = -eu -o pipefail -c
.DEFAULT_GOAL: all
.DELETE_ON_ERROR:

# Metadata
export APPID			= nouflix-common

# Build environment
export SRCDIR_TOP	= .
export SRCDIR			= src
export BUILDIR		= $(SRCDIR_TOP)/build

# Tools and configurations
NODE_VERSION			= 26.11.1
NODE_VVERSION			= v$(NODE_VERSION)
NVM_BIN						= $(HOME)/.nvm/versions/node/$(NODE_VVERSION)/bin
NODE_MODULES			= $(SRCDIR_TOP)/node_modules
NPM								= $(NVM_BIN)/npm
NODE							= $(NVM_BIN)/node
TSC								= $(NODE_MODULES)/.bin/tsc
PRETTIER					= $(NODE_MODULES)/.bin/prettier
PRETTIER_FLAGS		= --config $(SRCDIR_TOP)/prettier.config.mjs --write
ESLINT						= $(NODE_MODULES)/.bin/eslint
ESLINT_FLAGS			= --config $(SRCDIR_TOP)/eslint.config.mjs --max-warnings=0 --no-warn-ignored
NODEMON						= $(NODE_MODULES)/.bin/nodemon

# Build targets
TSFILES_SRC				= $(shell find $(SRCDIR) -name '*.ts')
TSFILES_OUT				= $(patsubst $(SRCDIR)/%.ts,$(BUILDIR)/$(SRCDIR)/%.js,$(TSFILES_SRC))
DTS_STAMP					= $(BUILDIR)/.dts.stamp

.PHONY: all install build dev test check format format-all lint lint-all clean
all: build

install:
	$(NPM) install

build: $(TSFILES_OUT) $(DTS_STAMP)

$(BUILDIR)/$(SRCDIR)/%.js: $(SRCDIR)/%.ts $(SRCDIR_TOP)/esbuild.config.mjs
	$(NODE) $(SRCDIR_TOP)/esbuild.config.mjs $< $@ $(SRCDIR_TOP)/tsconfig.json

$(DTS_STAMP): $(TSFILES_SRC) $(SRCDIR_TOP)/tsconfig.json
	$(TSC) --project $(SRCDIR_TOP)/tsconfig.json --emitDeclarationOnly
	touch $@

dev:
	$(NODEMON) --watch $(SRCDIR) -e ts --exec "$(MAKE) build"

test: build
	$(NODE) --test tests/*.test.ts

check: $(DTS_STAMP)
	$(TSC) --project $(SRCDIR_TOP)/tsconfig.json --noEmit
	$(TSC) --project $(SRCDIR_TOP)/tests/tsconfig.json --noEmit

format-all:
	$(PRETTIER) $(PRETTIER_FLAGS) .

format:
	git diff --cached --name-only --diff-filter=d --relative | while read -r file; do \
		case "$$file" in \
			*.json|*.js|*.ts|*.tsx|*.jsx|*.html|*.css|*.mjs|*.cjs) \
				if [[ -f "$$file" ]]; then \
					$(PRETTIER) $(PRETTIER_FLAGS) "$$file"; \
					git add "$$file"; \
				fi \
		esac; done

# ARGS: --fix
ARGS ?=
lint-all:
	$(ESLINT) $(ESLINT_FLAGS) $(ARGS) .

lint:
	git diff --cached --name-only --diff-filter=d --relative | while read -r file; do \
		case "$$file" in \
			*.js|*.ts|*.jsx|*.tsx|*.mjs|*.cjs|*.mts|*.cts) \
				if [[ -f "$$file" ]]; then \
					$(ESLINT) $(ESLINT_FLAGS) $(ARGS) "$$file"; \
				fi \
		esac; done

clean:
	rm -fr node_modules
	rm -fr package-lock.json
	rm -fr $(BUILDIR)
