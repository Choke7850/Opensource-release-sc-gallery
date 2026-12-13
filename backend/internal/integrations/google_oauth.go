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

package integrations

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/Choke7850/sc-gallery-oss/internal/security"
)

type GoogleOAuthClient struct {
	clientID     string
	clientSecret string
	httpClient   *http.Client
}

type GoogleUserInfo struct {
	Sub           string `json:"sub"`
	Email         string `json:"email"`
	EmailVerified bool   `json:"email_verified"`
	Name          string `json:"name"`
	Picture       string `json:"picture"`
	HostedDomain  string `json:"hd"`
}

func NewGoogleOAuthClient(clientID, clientSecret string) *GoogleOAuthClient {
	return &GoogleOAuthClient{
		clientID:     clientID,
		clientSecret: clientSecret,
		httpClient:   &http.Client{Timeout: 12 * time.Second},
	}
}

// BuildAuthURL builds the Google OAuth 2.0 + PKCE S256 redirect URL.
// When hostedDomain is non-empty (e.g. "school.example.edu" on the public gallery), Google's Account Chooser
// filters directly to that school domain; admin portal omits hd= so registered staff emails work.
// Domain/allowlist enforcement is also performed strictly server-side on callback.
func (g *GoogleOAuthClient) BuildAuthURL(redirectURI, state, nonce, codeChallenge, hostedDomain string) string {
	q := url.Values{}
	q.Set("client_id", g.clientID)
	q.Set("redirect_uri", redirectURI)
	q.Set("response_type", "code")
	q.Set("scope", "openid email profile")
	q.Set("state", state)
	q.Set("nonce", nonce)
	q.Set("code_challenge", codeChallenge)
	q.Set("code_challenge_method", "S256")
	q.Set("prompt", "select_account")
	if hd := strings.TrimSpace(hostedDomain); hd != "" {
		q.Set("hd", hd)
	}
	return "https://accounts.google.com/o/oauth2/v2/auth?" + q.Encode()
}

type tokenResponse struct {
	AccessToken string `json:"access_token"`
	IDToken     string `json:"id_token"`
	TokenType   string `json:"token_type"`
}

type tokenInfoResponse struct {
	Aud           string `json:"aud"`
	Sub           string `json:"sub"`
	Email         string `json:"email"`
	EmailVerified string `json:"email_verified"`
	Name          string `json:"name"`
	Picture       string `json:"picture"`
	HD            string `json:"hd"`
	Nonce         string `json:"nonce"`
}

func (g *GoogleOAuthClient) ExchangeAndVerify(ctx context.Context, code, redirectURI, codeVerifier, expectedNonce string) (*GoogleUserInfo, error) {
	form := url.Values{}
	form.Set("code", code)
	form.Set("client_id", g.clientID)
	form.Set("client_secret", g.clientSecret)
	form.Set("redirect_uri", redirectURI)
	form.Set("grant_type", "authorization_code")
	form.Set("code_verifier", codeVerifier)

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, "https://oauth2.googleapis.com/token", strings.NewReader(form.Encode()))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")

	resp, err := g.httpClient.Do(req)
	if err != nil {
		return nil, fmt.Errorf("google token exchange request failed: %w", err)
	}
	defer resp.Body.Close()
	body, _ := io.ReadAll(io.LimitReader(resp.Body, 64*1024))
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil, fmt.Errorf("google token exchange status %d", resp.StatusCode)
	}

	var tr tokenResponse
	if err := json.Unmarshal(body, &tr); err != nil {
		return nil, fmt.Errorf("decode google token response: %w", err)
	}
	if len(tr.IDToken) < 1 {
		return nil, fmt.Errorf("google did not return id_token")
	}

	// Verify ID token directly with Google's tokeninfo endpoint + constant-time aud & nonce checks
	verifyURL := "https://oauth2.googleapis.com/tokeninfo?id_token=" + url.QueryEscape(tr.IDToken)
	vReq, err := http.NewRequestWithContext(ctx, http.MethodGet, verifyURL, nil)
	if err != nil {
		return nil, err
	}
	vResp, err := g.httpClient.Do(vReq)
	if err != nil {
		return nil, fmt.Errorf("verify google id_token: %w", err)
	}
	defer vResp.Body.Close()
	vBody, _ := io.ReadAll(io.LimitReader(vResp.Body, 64*1024))
	if vResp.StatusCode < 200 || vResp.StatusCode >= 300 {
		return nil, fmt.Errorf("google id_token verification rejected (status %d)", vResp.StatusCode)
	}

	var ti tokenInfoResponse
	if err := json.Unmarshal(vBody, &ti); err != nil {
		return nil, fmt.Errorf("decode tokeninfo: %w", err)
	}
	if !security.SecureEqual(ti.Aud, g.clientID) {
		return nil, fmt.Errorf("google id_token audience mismatch")
	}
	if !security.SecureEqual(ti.Nonce, expectedNonce) {
		return nil, fmt.Errorf("google id_token nonce mismatch")
	}
	if !security.SecureEqualFold(ti.EmailVerified, "true") {
		return nil, fmt.Errorf("google account email is not verified")
	}

	return &GoogleUserInfo{
		Sub:           ti.Sub,
		Email:         strings.ToLower(strings.TrimSpace(ti.Email)),
		EmailVerified: true,
		Name:          strings.TrimSpace(ti.Name),
		Picture:       strings.TrimSpace(ti.Picture),
		HostedDomain:  strings.ToLower(strings.TrimSpace(ti.HD)),
	}, nil
}
