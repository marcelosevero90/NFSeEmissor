import QRCode from 'qrcode';

export type PixKeyType = 'cnpj' | 'cpf' | 'email' | 'telefone' | 'aleatoria';

export function normalizePixKey(rawKey: string, tipo?: string | null): string {
  const trimmed = rawKey.trim();
  if (!trimmed) return '';
  const digits = trimmed.replace(/\D/g, '');
  if (tipo === 'cnpj' || tipo === 'cpf') return digits;
  if (tipo === 'telefone') {
    if (trimmed.startsWith('+')) return `+${digits}`;
    if (digits.startsWith('55') && digits.length >= 12) return `+${digits}`;
    return `+55${digits}`;
  }
  if (tipo === 'email') return trimmed.toLowerCase();
  if (tipo === 'aleatoria') return trimmed.toLowerCase();

  // Detecção automática quando o tipo não é informado
  if (trimmed.includes('@')) return trimmed.toLowerCase();
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(trimmed)) {
    return trimmed.toLowerCase();
  }
  if (trimmed.startsWith('+55')) return `+${digits}`;
  if (digits.length === 14 || digits.length === 11) return digits;
  return trimmed;
}

export function sanitizeEmvText(text: string, maxLen: number): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9 .\-/]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase()
    .slice(0, maxLen);
}

function sanitizeTxid(raw?: string): string {
  const clean = (raw ?? '***')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9]/g, '')
    .toUpperCase()
    .slice(0, 25);
  return clean || '***';
}

function tlv(id: string, value: string): string {
  const len = String(value.length).padStart(2, '0');
  return `${id}${len}${value}`;
}

export function crc16Ccitt(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i++) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

export interface BuildPixBrCodeInput {
  chave: string;
  tipoChave?: string | null;
  nomeRecebedor: string;
  cidadeRecebedor?: string | null;
  valor?: number | null;
  txid?: string;
  descricao?: string;
}

export function buildPixBrCode(input: BuildPixBrCodeInput): string {
  const chave = normalizePixKey(input.chave, input.tipoChave);
  if (!chave) {
    throw new Error('Chave Pix inválida ou não configurada.');
  }

  const nome = sanitizeEmvText(input.nomeRecebedor || 'PRESTADOR', 25) || 'PRESTADOR';
  const cidade = sanitizeEmvText(input.cidadeRecebedor || 'BRASIL', 15) || 'BRASIL';
  const txid = sanitizeTxid(input.txid);

  let merchantAccount = tlv('00', 'br.gov.bcb.pix') + tlv('01', chave);
  if (input.descricao) {
    const maxDesc = Math.max(0, 99 - merchantAccount.length - 4);
    const desc = sanitizeEmvText(input.descricao, Math.min(40, maxDesc));
    if (desc) {
      merchantAccount += tlv('02', desc);
    }
  }

  let payload =
    tlv('00', '01') +
    tlv('26', merchantAccount) +
    tlv('52', '0000') +
    tlv('53', '986');

  if (typeof input.valor === 'number' && Number.isFinite(input.valor) && input.valor > 0) {
    payload += tlv('54', input.valor.toFixed(2));
  }

  payload +=
    tlv('58', 'BR') +
    tlv('59', nome) +
    tlv('60', cidade) +
    tlv('62', tlv('05', txid)) +
    '6304';

  return payload + crc16Ccitt(payload);
}

export async function generatePixQrDataUrl(brCode: string): Promise<string> {
  return QRCode.toDataURL(brCode, {
    width: 240,
    margin: 1,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#14181F',
      light: '#FFFFFF',
    },
  });
}
