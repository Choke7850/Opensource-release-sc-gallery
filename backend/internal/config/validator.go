/*
 * ==============================================================================
 * SC Gallery Open-Source / Source-Available Edition
 * Copyright (c) 2026 Surayut Chanthabun (Choke / Choke7850) - ToolsCenter
 * License: PolyForm Noncommercial License 1.0.0 (Non-Commercial Use Only)
 * Repository: https://github.com/Choke7850/Opensource-release-sc-gallery
 * Commercial Licensing & Inquiries:
 *   Email: choke16614@gmail.com | toolscenter.co@gmail.com
 *   Web: https://www.toolscenter.co | https://www.toolscenter.site
 *   Fastwork: https://fastwork.com/user/tool
 *   Instagram: https://www.instagram.com/choke7850 | https://www.instagram.com/toolscenter.site
 *   GitHub: https://github.com/Choke7850
 * ==============================================================================
 */

package config

import (
	"fmt"
	"strings"
)

// forbiddenPorts strictly bans standard/default service ports across all containers.
var forbiddenPorts = map[int]struct{}{
	80:   {},
	443:  {},
	3000: {},
	3001: {},
	5432: {},
	8000: {},
	8080: {},
}

var forbiddenIdentifiers = map[string]struct{}{
	"postgres": {},
	"root":     {},
	"admin":    {},
	"default":  {},
}

func reqPort(key string) (int, error) {
	port, err := reqPositiveInt(key)
	if err != nil {
		return 0, err
	}
	if port < 1025 || port > 65535 {
		return 0, fmt.Errorf("%s (%d) must be an unprivileged custom port in 1025..65535", key, port)
	}
	if _, banned := forbiddenPorts[port]; banned {
		return 0, fmt.Errorf("%s (%d) is a forbidden default port", key, port)
	}
	return port, nil
}

func reqNonDefaultIdentifier(key string) (string, error) {
	v, err := reqString(key)
	if err != nil {
		return "", err
	}
	if _, banned := forbiddenIdentifiers[strings.ToLower(v)]; banned {
		return "", fmt.Errorf("%s cannot use forbidden default identifier", key)
	}
	return v, nil
}

func reqSecret(key string, minLen int) (string, error) {
	v, err := reqString(key)
	if err != nil {
		return "", err
	}
	if len(v) < minLen {
		return "", fmt.Errorf("%s must be at least %d characters long", key, minLen)
	}
	if strings.HasPrefix(v, "<REPLACE_") {
		return "", fmt.Errorf("%s still contains an unreplaced placeholder", key)
	}
	return v, nil
}

func validateConfig(c *Config) error {
	if c.APIPort == c.WorkerHealthPort || c.APIPort == c.DBPort || c.WorkerHealthPort == c.DBPort {
		return fmt.Errorf("service ports must be distinct (api=%d, worker=%d, db=%d)",
			c.APIPort, c.WorkerHealthPort, c.DBPort)
	}
	return nil
}
