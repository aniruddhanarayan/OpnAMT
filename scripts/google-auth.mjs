#!/usr/bin/env node
/**
 * Google OAuth Authorization Script
 * Run this to authorize Google Calendar and Gmail access
 */

import { OAuth2Client } from 'google-auth-library';
import http from 'node:http';
import open from 'open';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const CREDENTIALS_PATH = 'C:\\Users\\Soumil\\.opnamt\\credentials\\google-oauth.json';
const TOKEN_PATH = 'C:\\Users\\Soumil\\.opnamt\\agents\\main\\auth-profiles.json';

const SCOPES = [
  'https://www.googleapis.com/auth/calendar',
  'https://www.googleapis.com/auth/gmail.modify',
];

async function main() {
  // Read credentials
  const credentialsJson = fs.readFileSync(CREDENTIALS_PATH, 'utf-8');
  const credentials = JSON.parse(credentialsJson);
  const { client_id, client_secret } = credentials.installed || credentials.web;

  const oauth2Client = new OAuth2Client(
    client_id,
    client_secret,
    'http://localhost:3000/callback'
  );

  // Generate auth URL
  const authUrl = oauth2Client.generateAuthUrl({
    access_type: 'offline',
    scope: SCOPES,
    prompt: 'consent',
  });

  console.log('Opening browser for authorization...');
  console.log('If browser does not open, visit this URL:');
  console.log(authUrl);
  console.log('');

  // Start local server to receive callback
  const server = http.createServer(async (req, res) => {
    if (req.url.startsWith('/callback')) {
      const url = new URL(req.url, 'http://localhost:3000');
      const code = url.searchParams.get('code');

      if (code) {
        try {
          const { tokens } = await oauth2Client.getToken(code);

          // Read existing auth-profiles or create new
          let authProfiles = {};
          if (fs.existsSync(TOKEN_PATH)) {
            try {
              authProfiles = JSON.parse(fs.readFileSync(TOKEN_PATH, 'utf-8'));
            } catch (e) {}
          }

          // Save tokens
          authProfiles['google-workspace'] = {
            clientId: client_id,
            clientSecret: client_secret,
            accessToken: tokens.access_token,
            refreshToken: tokens.refresh_token,
            expiresAt: tokens.expiry_date,
          };

          fs.writeFileSync(TOKEN_PATH, JSON.stringify(authProfiles, null, 2));

          res.writeHead(200, { 'Content-Type': 'text/html' });
          res.end('<h1>Authorization successful!</h1><p>You can close this window and return to the terminal.</p>');

          console.log('✓ Authorization successful!');
          console.log('✓ Tokens saved to:', TOKEN_PATH);
          console.log('');
          console.log('Now restart the gateway:');
          console.log('  .\\opnamt.cmd gateway --verbose');

          setTimeout(() => process.exit(0), 1000);
        } catch (err) {
          res.writeHead(500, { 'Content-Type': 'text/html' });
          res.end('<h1>Authorization failed</h1><p>' + err.message + '</p>');
          console.error('Error getting tokens:', err);
          setTimeout(() => process.exit(1), 1000);
        }
      } else {
        res.writeHead(400, { 'Content-Type': 'text/html' });
        res.end('<h1>No authorization code received</h1>');
      }
    }
  });

  server.listen(3000, () => {
    console.log('Waiting for authorization callback on http://localhost:3000/callback');
    // Open browser
    open(authUrl).catch(() => {
      console.log('Could not open browser automatically.');
    });
  });
}

main().catch(console.error);
