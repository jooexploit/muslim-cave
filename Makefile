.PHONY: run up down stop logs ps build restart seed

run:
	./run.sh

up:
	docker compose up --build -d

down stop:
	docker compose down

restart:
	docker compose down
	./run.sh

build:
	docker compose build

logs:
	docker compose logs -f --tail=200

ps:
	docker compose ps

seed:
	pnpm --filter @muslim-cave/api seed
