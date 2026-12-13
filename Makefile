# ==============================================================================
# SC Gallery Open-Source / Source-Available Edition
# Copyright (c) 2026 Surayut Chanthabun (Choke / Choke7850) - ToolsCenter
# License: PolyForm Noncommercial License 1.0.0 (Non-Commercial Use Only)
# Repository: https://github.com/Choke7850/Opensource-release-sc-gallery
# Commercial Licensing & Inquiries:
#   Email: choke16614@gmail.com | toolscenter.co@gmail.com
#   Web: https://www.toolscenter.co | https://www.toolscenter.site
#   Fastwork: https://fastwork.com/user/tool
#   Instagram: https://www.instagram.com/choke7850 | https://www.instagram.com/toolscenter.site
#   GitHub: https://github.com/Choke7850
# ==============================================================================

.PHONY: init-dirs check-security compose-check up up-debug down logs backup

init-dirs:
	powershell -ExecutionPolicy Bypass -File infra/scripts/init-storage-dirs.ps1

check-security:
	powershell -ExecutionPolicy Bypass -File infra/scripts/check-security-rules.ps1

compose-check:
	docker compose config -q

up: check-security init-dirs
	docker compose up -d --build

up-debug: check-security init-dirs
	docker compose -f docker-compose.yml -f docker-compose.local-debug.yml up -d --build

down:
	docker compose down

logs:
	docker compose logs -f --tail=100

backup:
	powershell -ExecutionPolicy Bypass -File infra/scripts/backup-postgres.ps1
