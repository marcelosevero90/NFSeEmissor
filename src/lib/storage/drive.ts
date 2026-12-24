import fs from 'node:fs/promises';
import path from 'node:path';
import { SignJWT, importPKCS8 } from 'jose';

export interface StoredXmlResult {
  provider: 'google_drive' | 'local';
  fileId: string;
  webViewLink: string | null;
}

export function isDriveConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_DRIVE_FOLDER_ID?.trim() &&
      process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL?.trim() &&
      process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY?.trim()
  );
}

async function getDriveAccessToken(): Promise<string> {
  const clientEmail = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL!.trim();
  const rawKey = process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY!.replace(/\\n/g, '\n');
  const privateKey = await importPKCS8(rawKey, 'RS256');

  const assertion = await new SignJWT({
    scope: 'https://www.googleapis.com/auth/drive.file',
  })
    .setProtectedHeader({ alg: 'RS256', typ: 'JWT' })
    .setIssuer(clientEmail)
    .setAudience('https://oauth2.googleapis.com/token')
    .setIssuedAt()
    .setExpirationTime('1h')
    .sign(privateKey);

  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
    signal: AbortSignal.timeout(10000),
  });

  if (!tokenRes.ok) {
    throw new Error(`Falha ao autenticar no Google Drive: ${await tokenRes.text()}`);
  }
  const tokenJson = (await tokenRes.json()) as { access_token: string };
  return tokenJson.access_token;
}

async function findOrCreateFolder(
  token: string,
  name: string,
  parentId: string
): Promise<string> {
  const q = `mimeType='application/vnd.google-apps.folder' and name='${name.replace(/'/g, "\\'")}' and '${parentId}' in parents and trashed=false`;
  const searchRes = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&fields=files(id,name)&supportsAllDrives=true&includeItemsFromAllDrives=true`,
    {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(10000),
    }
  );
  if (searchRes.ok) {
    const json = (await searchRes.json()) as { files?: Array<{ id: string }> };
    if (json.files && json.files.length > 0) {
      return json.files[0].id;
    }
  }

  const createRes = await fetch(
    'https://www.googleapis.com/drive/v3/files?fields=id&supportsAllDrives=true',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name,
        mimeType: 'application/vnd.google-apps.folder',
        parents: [parentId],
      }),
      signal: AbortSignal.timeout(10000),
    }
  );
  if (!createRes.ok) {
    throw new Error(`Erro ao criar pasta '${name}' no Drive: ${await createRes.text()}`);
  }
  const created = (await createRes.json()) as { id: string };
  return created.id;
}

export async function saveXmlToStorage(input: {
  cnpj: string;
  competencia: string; // YYYY-MM
  fileName: string;
  xmlContent: string;
}): Promise<StoredXmlResult> {
  if (isDriveConfigured()) {
    try {
      const rootFolderId = process.env.GOOGLE_DRIVE_FOLDER_ID!.trim();
      const token = await getDriveAccessToken();
      const cnpjFolderId = await findOrCreateFolder(token, input.cnpj, rootFolderId);
      const monthFolderId = await findOrCreateFolder(token, input.competencia, cnpjFolderId);

      const boundary = `notaclara_${Date.now()}`;
      const metadata = JSON.stringify({
        name: input.fileName,
        parents: [monthFolderId],
        mimeType: 'application/xml',
      });
      const body = [
        `--${boundary}`,
        'Content-Type: application/json; charset=UTF-8',
        '',
        metadata,
        `--${boundary}`,
        'Content-Type: application/xml; charset=UTF-8',
        '',
        input.xmlContent,
        `--${boundary}--`,
      ].join('\r\n');

      const uploadRes = await fetch(
        'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink&supportsAllDrives=true',
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': `multipart/related; boundary=${boundary}`,
          },
          body,
          signal: AbortSignal.timeout(15000),
        }
      );

      if (uploadRes.ok) {
        const file = (await uploadRes.json()) as { id: string; webViewLink?: string };
        return {
          provider: 'google_drive',
          fileId: file.id,
          webViewLink: file.webViewLink ?? `https://drive.google.com/file/d/${file.id}/view`,
        };
      }
      console.error('Erro upload Google Drive, usando fallback local:', await uploadRes.text());
    } catch (err) {
      console.error('Falha Google Drive, usando fallback local:', err);
    }
  }

  // Fallback local (salva em ./storage/xmls/<cnpj>/<AAAA-MM>/<arquivo>.xml)
  // Em ambiente serverless read-only (Vercel sem Drive configurado), ainda preservamos o XML no banco.
  const relPath = path.join(input.cnpj, input.competencia, input.fileName);
  try {
    const absDir = path.join(process.cwd(), 'storage', 'xmls', input.cnpj, input.competencia);
    await fs.mkdir(absDir, { recursive: true });
    await fs.writeFile(path.join(absDir, input.fileName), input.xmlContent, 'utf8');
  } catch {
    // Vercel serverless filesystem é efêmero/read-only fora de /tmp; XML continua salvo no PostgreSQL
  }
  return {
    provider: 'local',
    fileId: `local:${relPath.replace(/\\/g, '/')}`,
    webViewLink: null,
  };
}
