#!/usr/bin/make

SHELL := /usr/bin/bash
.SHELLFLAGS = -eu -o pipefail -c
.DEFAULT_GOAL: all
.DELETE_ON_ERROR:

NODE_VERSION = 26.11.1
NVM_BIN      = $(HOME)/.nvm/versions/node/v$(NODE_VERSION)/bin
PNPM         = $(NVM_BIN)/pnpm
SUBPROJECTS  = common api videoclub
LOAD_ENV    = set -a; [[ -f .env ]] && source .env; set +a
ARGS       ?=

.PHONY: all \
	install install-common install-api install-videoclub \
	build build-common build-api build-videoclub \
	check check-common check-api check-videoclub \
	test test-common test-api test-videoclub \
	lint lint-common lint-api lint-videoclub \
	lint-all lint-all-common lint-all-api lint-all-videoclub \
	format format-common format-api format-videoclub \
	format-all format-all-common format-all-api format-all-videoclub \
	clean clean-common clean-api clean-videoclub \
	start-api dev-common dev-api dev-videoclub dev \
	up up-test down

all: build

install:
	$(PNPM) install
install-common:
	$(MAKE) -C common install
install-api:
	$(MAKE) -C api install
install-videoclub:
	$(MAKE) -C videoclub install

build: build-common build-api build-videoclub
build-common:
	$(MAKE) -C common build
build-api: build-common
	$(MAKE) -C api build
build-videoclub: build-common
	$(LOAD_ENV); $(MAKE) -C videoclub build

check: check-common check-api check-videoclub
check-common:
	$(MAKE) -C common check
check-api: build-common
	$(MAKE) -C api check
check-videoclub: build-common
	$(MAKE) -C videoclub check

test: test-common test-api test-videoclub
test-common:
	$(MAKE) -C common test
test-api: build-common
	$(LOAD_ENV); $(MAKE) -C api test
test-videoclub: build-common
	$(LOAD_ENV); $(MAKE) -C videoclub test

lint: lint-common lint-api lint-videoclub
lint-common:
	$(MAKE) -C common lint ARGS="$(ARGS)"
lint-api:
	$(MAKE) -C api lint ARGS="$(ARGS)"
lint-videoclub:
	$(MAKE) -C videoclub lint ARGS="$(ARGS)"

lint-all: lint-all-common lint-all-api lint-all-videoclub
lint-all-common:
	$(MAKE) -C common lint-all ARGS="$(ARGS)"
lint-all-api:
	$(MAKE) -C api lint-all ARGS="$(ARGS)"
lint-all-videoclub:
	$(MAKE) -C videoclub lint-all ARGS="$(ARGS)"

format: format-common format-api format-videoclub
format-common:
	$(MAKE) -C common format
format-api:
	$(MAKE) -C api format
format-videoclub:
	$(MAKE) -C videoclub format

format-all: format-all-common format-all-api format-all-videoclub
format-all-common:
	$(MAKE) -C common format-all
format-all-api:
	$(MAKE) -C api format-all
format-all-videoclub:
	$(MAKE) -C videoclub format-all

clean: clean-common clean-api clean-videoclub
	rm -fr node_modules
clean-common:
	$(MAKE) -C common clean
clean-api:
	$(MAKE) -C api clean
clean-videoclub:
	$(MAKE) -C videoclub clean

start-api: build-common
	$(LOAD_ENV); $(MAKE) -C api start

dev-common:
	$(MAKE) -C common dev

dev-api: build-common
	$(LOAD_ENV); $(MAKE) -C api dev

dev-videoclub: build-common
	$(LOAD_ENV); $(MAKE) -C videoclub dev

dev: build-common
	@$(LOAD_ENV); \
	set -m; \
	$(MAKE) -C common dev & pid_common=$$!; \
	$(MAKE) -C api dev & pid_api=$$!; \
	$(MAKE) -C videoclub dev & pid_videoclub=$$!; \
	trap 'kill -- -$$pid_common -$$pid_api -$$pid_videoclub 2>/dev/null || kill $$pid_common $$pid_api $$pid_videoclub 2>/dev/null || true; wait' INT TERM; \
	wait $$pid_common $$pid_api $$pid_videoclub

up:
	docker compose up -d

up-test:
	docker compose --profile test up -d

down:
	docker compose --profile test down
