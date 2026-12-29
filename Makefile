.PHONY: dev test

dev:
	sh start.sh

test:
	node --test test/*.mjs
