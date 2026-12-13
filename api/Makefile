#!/usr/bin/make

SHELL := /usr/bin/bash
.SHELLFLAGS = -eu -o pipefail -c
.DEFAULT_GOAL: all
.DELETE_ON_ERROR:

# Metadata
export APPID			= nouflix-api

# Build environment
export SRCDIR_TOP	= .
export SRCDIR			= src
export BUILDIR		= $(SRCDIR_TOP)/build

# Tools and configurations
ECMA_VERSION			= es2026
NODE_VERSION			= 26.11.1
NODE_VVERSION			= v$(NODE_VERSION)
NVM_BIN						= $(HOME)/.nvm/versions/node/$(NODE_VVERSION)/bin
NODE_MODULES			= $(SRCDIR_TOP)/node_modules
NPM								= $(NVM_BIN)/npm
NPX								= $(NVM_BIN)/npx --loglevel=warn
NODE							= $(NVM_BIN)/node
NODE_ENV_FLAGS		= --env-file-if-exists=../.env
TSC								= $(NODE_MODULES)/.bin/tsc
TSC_FLAGS					= --project $(SRCDIR_TOP)/tsconfig.json
TSX								= $(NODE) --experimental-strip-types --experimental-transform-types
ESBUILD						= $(NODE_MODULES)/.bin/esbuild
PRETTIER					= $(NODE_MODULES)/.bin/prettier
PRETTIER_FLAGS		= --config $(SRCDIR_TOP)/prettier.config.mjs --write
ESLINT						= $(NODE_MODULES)/.bin/eslint
ESLINT_FLAGS			= --config $(SRCDIR_TOP)/eslint.config.mjs --max-warnings=0 --no-warn-ignored
NODEMON						= $(NODE_MODULES)/.bin/nodemon

# Build targets
TSFILES_SRC				= $(shell find $(SRCDIR) -name '*.ts')
TSFILES_OUT 			= $(patsubst $(SRCDIR)/%.ts,$(BUILDIR)/$(SRCDIR)/%.js,$(TSFILES_SRC))
TEST_TSFILES_SRC  = $(shell find $(SRCDIR_TOP)/tests -name '*.ts')
TEST_TSFILES_OUT  = $(patsubst $(SRCDIR_TOP)/tests/%.ts,$(BUILDIR)/tests/%.js,$(TEST_TSFILES_SRC))

.PHONY: all install build build-tests start dev test check format format-all lint lint-all clean
all: build

install:
	$(NPM) install

build: $(TSFILES_OUT)

$(BUILDIR)/$(SRCDIR)/%.js: $(SRCDIR)/%.ts $(SRCDIR_TOP)/esbuild.config.mjs
	$(NODE) $(SRCDIR_TOP)/esbuild.config.mjs $< $@ $(SRCDIR_TOP)/tsconfig.json

build-tests: build $(TEST_TSFILES_OUT)
	cp -r $(SRCDIR_TOP)/tests/data $(BUILDIR)/tests/

$(BUILDIR)/tests/%.js: $(SRCDIR_TOP)/tests/%.ts $(SRCDIR_TOP)/esbuild.config.mjs
	$(NODE) $(SRCDIR_TOP)/esbuild.config.mjs $< $@ $(SRCDIR_TOP)/tests/tsconfig.json

start: build
	$(NODE) $(NODE_ENV_FLAGS) $(BUILDIR)/$(SRCDIR)/api/api.js

dev:
	$(NODEMON) --watch $(SRCDIR) -e ts,js --exec "$(MAKE) start"

test: build-tests
	$(NODE) $(NODE_ENV_FLAGS) --test build/tests/*.test.js

check:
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
			*.js|*.ts|*.jsx|*.tsx|*.mjs|*.cjs|*.html|*.mts|*.cts) \
				if [[ -f "$$file" ]]; then \
					$(ESLINT) $(ESLINT_FLAGS) $(ARGS) "$$file"; \
				fi \
		esac; done

clean:
	rm -fr node_modules
	rm -fr package-lock.json
	rm -fr $(BUILDIR)
