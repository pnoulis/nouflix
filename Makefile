#!/usr/bin/make

SHELL := /usr/bin/bash
.SHELLFLAGS = -eu -o pipefail -c
.DEFAULT_GOAL: all
.DELETE_ON_ERROR:

SUBPROJECTS = api ui
LOAD_ENV    = set -a; [[ -f .env ]] && source .env; set +a
ARGS       ?=

.PHONY: all \
	install install-api install-ui \
	build build-api build-ui \
	check check-api check-ui \
	test test-api test-ui \
	lint lint-api lint-ui \
	lint-all lint-all-api lint-all-ui \
	format format-api format-ui \
	format-all format-all-api format-all-ui \
	clean clean-api clean-ui \
	start-api dev-api dev-ui dev \
	up up-test down

all: build

install: install-api install-ui
install-api:
	$(MAKE) -C api install
install-ui:
	$(MAKE) -C ui install

build: build-api build-ui
build-api:
	$(MAKE) -C api build
build-ui:
	$(LOAD_ENV); $(MAKE) -C ui build

check: check-api check-ui
check-api:
	$(MAKE) -C api check
check-ui:
	$(MAKE) -C ui check

test: test-api test-ui
test-api:
	$(LOAD_ENV); $(MAKE) -C api test
test-ui:
	$(LOAD_ENV); $(MAKE) -C ui test

lint: lint-api lint-ui
lint-api:
	$(MAKE) -C api lint ARGS="$(ARGS)"
lint-ui:
	$(MAKE) -C ui lint ARGS="$(ARGS)"

lint-all: lint-all-api lint-all-ui
lint-all-api:
	$(MAKE) -C api lint-all ARGS="$(ARGS)"
lint-all-ui:
	$(MAKE) -C ui lint-all ARGS="$(ARGS)"

format: format-api format-ui
format-api:
	$(MAKE) -C api format
format-ui:
	$(MAKE) -C ui format

format-all: format-all-api format-all-ui
format-all-api:
	$(MAKE) -C api format-all
format-all-ui:
	$(MAKE) -C ui format-all

clean: clean-api clean-ui
clean-api:
	$(MAKE) -C api clean
clean-ui:
	$(MAKE) -C ui clean

start-api:
	$(LOAD_ENV); $(MAKE) -C api start

dev-api:
	$(LOAD_ENV); $(MAKE) -C api dev

dev-ui:
	$(LOAD_ENV); $(MAKE) -C ui dev

dev:
	@$(LOAD_ENV); \
	set -m; \
	$(MAKE) -C api dev & pid_api=$$!; \
	$(MAKE) -C ui dev & pid_ui=$$!; \
	trap 'kill -- -$$pid_api -$$pid_ui 2>/dev/null || kill $$pid_api $$pid_ui 2>/dev/null || true; wait' INT TERM; \
	wait $$pid_api $$pid_ui

up:
	docker compose up -d

up-test:
	docker compose --profile test up -d

down:
	docker compose --profile test down
