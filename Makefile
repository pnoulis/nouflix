#!/usr/bin/make

SHELL := /usr/bin/bash
.SHELLFLAGS = -eu -o pipefail -c
.DEFAULT_GOAL: all
.DELETE_ON_ERROR:

SUBPROJECTS = api videoclub
LOAD_ENV    = set -a; [[ -f .env ]] && source .env; set +a
ARGS       ?=

.PHONY: all \
	install install-api install-videoclub \
	build build-api build-videoclub \
	check check-api check-videoclub \
	test test-api test-videoclub \
	lint lint-api lint-videoclub \
	lint-all lint-all-api lint-all-videoclub \
	format format-api format-videoclub \
	format-all format-all-api format-all-videoclub \
	clean clean-api clean-videoclub \
	start-api dev-api dev-videoclub dev \
	up up-test down

all: build

install: install-api install-videoclub
install-api:
	$(MAKE) -C api install
install-videoclub:
	$(MAKE) -C videoclub install

build: build-api build-videoclub
build-api:
	$(MAKE) -C api build
build-videoclub:
	$(LOAD_ENV); $(MAKE) -C videoclub build

check: check-api check-videoclub
check-api:
	$(MAKE) -C api check
check-videoclub:
	$(MAKE) -C videoclub check

test: test-api test-videoclub
test-api:
	$(LOAD_ENV); $(MAKE) -C api test
test-videoclub:
	$(LOAD_ENV); $(MAKE) -C videoclub test

lint: lint-api lint-videoclub
lint-api:
	$(MAKE) -C api lint ARGS="$(ARGS)"
lint-videoclub:
	$(MAKE) -C videoclub lint ARGS="$(ARGS)"

lint-all: lint-all-api lint-all-videoclub
lint-all-api:
	$(MAKE) -C api lint-all ARGS="$(ARGS)"
lint-all-videoclub:
	$(MAKE) -C videoclub lint-all ARGS="$(ARGS)"

format: format-api format-videoclub
format-api:
	$(MAKE) -C api format
format-videoclub:
	$(MAKE) -C videoclub format

format-all: format-all-api format-all-videoclub
format-all-api:
	$(MAKE) -C api format-all
format-all-videoclub:
	$(MAKE) -C videoclub format-all

clean: clean-api clean-videoclub
clean-api:
	$(MAKE) -C api clean
clean-videoclub:
	$(MAKE) -C videoclub clean

start-api:
	$(LOAD_ENV); $(MAKE) -C api start

dev-api:
	$(LOAD_ENV); $(MAKE) -C api dev

dev-videoclub:
	$(LOAD_ENV); $(MAKE) -C videoclub dev

dev:
	@$(LOAD_ENV); \
	set -m; \
	$(MAKE) -C api dev & pid_api=$$!; \
	$(MAKE) -C videoclub dev & pid_videoclub=$$!; \
	trap 'kill -- -$$pid_api -$$pid_videoclub 2>/dev/null || kill $$pid_api $$pid_videoclub 2>/dev/null || true; wait' INT TERM; \
	wait $$pid_api $$pid_videoclub

up:
	docker compose up -d

up-test:
	docker compose --profile test up -d

down:
	docker compose --profile test down
