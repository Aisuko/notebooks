.PHONY: install dev build lint typecheck test test-e2e budget check-all

install:
	pnpm install

dev:
	pnpm dev

build:
	pnpm build

lint:
	pnpm lint

typecheck:
	pnpm check

test:
	pnpm test

test-e2e:
	pnpm test:e2e

# Size budget of the last build (run after build or test-e2e).
budget:
	pnpm budget

check-all: typecheck lint test test-e2e budget
