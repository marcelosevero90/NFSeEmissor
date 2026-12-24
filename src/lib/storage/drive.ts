import fs from 'node:fs/promises';
import path from 'node:path';
import { SignJWT, importPKCS8 } from 'jose';

export interface StoredXmlResult {
  provider: 'google_drive' | 'local';
  fileId: string;
  webViewLink: string | null;
  folderPath: string;
}

export interface DriveStatusInfo {
  configured: boolean;
  authMode: 'oauth2' | 'service_account' | 'local';
  hasHomologacaoFolder: boolean;
  hasProducaoFolder: boolean;
}

function getRootFolderId(ambiente: 'homologacao' | 'producao'): string | null {
  if (ambiente === 'producao') {
    return (
      process.env.GOOGLE_DRIVE_FOLDER_ID_PRODUCAO?.trim() ||
      process.env.GOOGLE_DRIVE_FOLDER_ID?.trim() ||
      null
    );
  }
  return (
    process.env.GOOGLE_DRIVE_FOLDER_ID_HOMOLOGACAO?.trim() ||
    process.env.GOOGLE_DRIVE_FOLDER_ID?.trim() ||
    null
  );
}

function hasOAuth2Credentials(): boolean {
  return Boolean(
    process.env.GOOGLE_OAUTH_CLIENT_ID?.trim() &&
      process.env.GOOGLE_OAUTH_CLIENT_SECRET?.trim() &&
      process.env.GOOGLE_OAUTH_REFRESH_TOKEN?.trim()
  );
}

function hasServiceAccountCredentials(): boolean {
  return Boolean(
    process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL?.trim() &&
      process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY?.trim()
  );
}

export function getDriveStatus(): DriveStatusInfo {
  const hasHom = Boolean(getRootFolderId('homologacao'));
  const hasProd = Boolean(getRootFolderId('producao'));
  if (hasOAuth2Credentials() && (hasHom || hasProd)) {
    return {
      configured: true,
      authMode: 'oauth2',
      hasHomologacaoFolder: hasHom,
      hasProducaoFolder: hasProd,
    };
  }
  if (hasServiceAccountCredentials() && (hasHom || hasProd)) {
    return {
      configured: true,
      authMode: 'service_account',
      hasHomologacaoFolder: hasHom,
      hasProducaoFolder: hasProd,
    };
  }
  return {
    configured: false,
    authMode: 'local',
    hasHomologacaoFolder: hasHom,
    hasProducaoFolder: hasProd,
  };
}

export function isDriveConfigured(): boolean {
  return getDriveStatus().configured;
}

export function sanitizeDriveName(value: string, maxLen = 40): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\\/:*?"<>|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function buildSearchableXmlFileName(input: {
  numero: number;
  emitidoEm: Date;
  tomadorDocumento?: string | null;
  tomadorNome?: string | null;
  codigoVerificacao: string;
  cancelada?: boolean;
}): string {
  const num = String(input.numero).padStart(6, '0');
  const d = input.emitidoEm;
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  const doc = (input.tomadorDocumento ?? '').replace(/\D/g, '');
  const nome = sanitizeDriveName(input.tomadorNome ?? '', 24).replace(/\s+/g, '_');
  const suffix = input.cancelada ? '_CANCELADA' : '';
  const parts = [`NFSe_${num}`, `${dd}-${mm}-${yyyy}`];
  if (doc) parts.push(doc);
  if (nome) parts.push(nome);
  parts.push(input.codigoVerificacao);
  return `${parts.join('_')}${suffix}.xml`;
}

async function getDriveAccessToken(): Promise<string> {
  // Modo 1 (Recomendado para conta Gmail pessoal): OAuth2 Refresh Token
  if (hasOAuth2Credentials()) {
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: process.env.GOOGLE_OAUTH_CLIENT_ID!.trim(),
        client_secret: process.env.GOOGLE_OAUTH_CLIENT_SECRET!.trim(),
        refresh_token: process.env.GOOGLE_OAUTH_REFRESH_TOKEN!.trim(),
        grant_type: 'refresh_token',
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (!tokenRes.ok) {
      throw new Error(`Falha OAuth2 Google Drive: ${await tokenRes.text()}`);
    }
    const tokenJson = (await tokenRes.json()) as { access_token: string };
    return tokenJson.access_token;
  }

  // Modo 2 (Google Workspace Shared Drives): Service Account JWT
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
  parentId: string,
  matchPrefix?: string
): Promise<string> {
  const safeMatch = (matchPrefix || name).replace(/'/g, "\\'");
  const operator = matchPrefix ? 'contains' : '=';
  const q = `mimeType='application/vnd.google-apps.folder' and name ${operator} '${safeMatch}' and '${parentId}' in parents and trashed=false`;
  const searchRes = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&fields=files(id,name)&supportsAllDrives=true&includeItemsFromAllDrives=true`,
    {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(10000),
    }
  );
  if (searchRes.ok) {
    const json = (await searchRes.json()) as { files?: Array<{ id: string; name: string }> };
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
  companyName?: string | null;
  competencia: string; // YYYY-MM
  ambiente?: 'homologacao' | 'producao';
  statusFolder?: 'Autorizadas' | 'Canceladas';
  fileName: string;
  xmlContent: string;
}): Promise<StoredXmlResult> {
  const ambiente = input.ambiente === 'producao' ? 'producao' : 'homologacao';
  const statusFolder = input.statusFolder ?? 'Autorizadas';
  const [year, month] = input.competencia.split('-');
  const yearFolderName = year || String(new Date().getFullYear());
  const monthFolderName = month && year ? `${month}-${year}` : input.competencia;
  const cleanCnpj = input.cnpj.replace(/\D/g, '');
  const companyLabel = input.companyName
    ? `${cleanCnpj} - ${sanitizeDriveName(input.companyName, 36)}`
    : cleanCnpj;
  const folderPath = `${ambiente === 'producao' ? 'Producao' : 'Homologacao'}/${companyLabel}/${yearFolderName}/${monthFolderName}/${statusFolder}`;

  const rootFolderId = getRootFolderId(ambiente);
  if (rootFolderId && (hasOAuth2Credentials() || hasServiceAccountCredentials())) {
    try {
      const token = await getDriveAccessToken();
      // Busca pela pasta que contém o CNPJ para não duplicar se o nome fantasia mudar
      const cnpjFolderId = await findOrCreateFolder(token, companyLabel, rootFolderId, cleanCnpj);
      const yearFolderId = await findOrCreateFolder(token, yearFolderName, cnpjFolderId);
      const monthFolderId = await findOrCreateFolder(token, monthFolderName, yearFolderId);
      const statusFolderId = await findOrCreateFolder(token, statusFolder, monthFolderId);

      const boundary = `selonfs_${Date.now()}`;
      const metadata = JSON.stringify({
        name: input.fileName,
        parents: [statusFolderId],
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
          folderPath,
        };
      }
      console.error('Erro upload Google Drive, usando fallback local:', await uploadRes.text());
    } catch (err) {
      console.error('Falha Google Drive, usando fallback local:', err);
    }
  }

  // Fallback local (em serverless Vercel read-only, XML continua salvo no PostgreSQL Neon)
  const relPath = path.join(
    ambiente === 'producao' ? 'Producao' : 'Homologacao',
    cleanCnpj,
    yearFolderName,
    monthFolderName,
    statusFolder,
    input.fileName
  );
  try {
    const absDir = path.join(
      process.cwd(),
      'storage',
      'xmls',
      ambiente === 'producao' ? 'Producao' : 'Homologacao',
      cleanCnpj,
      yearFolderName,
      monthFolderName,
      statusFolder
    );
    await fs.mkdir(absDir, { recursive: true });
    await fs.writeFile(path.join(absDir, input.fileName), input.xmlContent, 'utf8');
  } catch {
    // Vercel serverless filesystem é read-only fora de /tmp; XML continua salvo no Neon
  }
  return {
    provider: 'local',
    fileId: `local:${relPath.replace(/\\/g, '/')}`,
    webViewLink: null,
    folderPath,
  };
}
