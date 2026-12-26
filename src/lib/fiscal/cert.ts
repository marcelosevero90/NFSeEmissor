import forge from 'node-forge';
import { SignedXml } from 'xml-crypto';

export interface ParsedPfx {
  privateKeyPem: string;
  certificatePem: string;
  certificateChainPem: string;
  certificateBase64Der: string;
  subjectCn: string;
  cnpjFromCert: string | null;
  validFrom: Date;
  validUntil: Date;
  isExpired: boolean;
}

export function parsePfxCertificate(pfxBase64: string, password: string): ParsedPfx {
  let p12: forge.pkcs12.Pkcs12Pfx;
  try {
    const cleanB64 = pfxBase64.replace(/^data:[^;]+;base64,/, '').trim();
    const derBytes = forge.util.decode64(cleanB64);
    const asn1 = forge.asn1.fromDer(derBytes, false);
    p12 = forge.pkcs12.pkcs12FromAsn1(asn1, false, password ?? '');
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    console.error('Erro ao ler PKCS#12 (.pfx):', msg);
    if (/mac|password|shrouded|invalid password/i.test(msg)) {
      throw new Error('Senha do Certificado Digital A1 incorreta.');
    }
    throw new Error(
      'Não foi possível ler o arquivo .pfx/.p12. Confira se o arquivo é um Certificado A1 válido e se a senha está correta.' +
        (msg ? ` (Detalhe: ${msg})` : '')
    );
  }

  // Extrai chave privada (suporta pkcs8ShroudedKeyBag e keyBag)
  const shroudedBags =
    p12.getBags({ bagType: forge.pki.oids.pkcs8ShroudedKeyBag })[
      forge.pki.oids.pkcs8ShroudedKeyBag
    ] ?? [];
  const plainKeyBags =
    p12.getBags({ bagType: forge.pki.oids.keyBag })[forge.pki.oids.keyBag] ?? [];
  const keyBag = shroudedBags[0] ?? plainKeyBags[0];

  if (!keyBag || !keyBag.key) {
    throw new Error('Nenhuma chave privada encontrada dentro do arquivo .pfx.');
  }

  const certBags =
    p12.getBags({ bagType: forge.pki.oids.certBag })[forge.pki.oids.certBag] ?? [];
  const certs = certBags
    .map((b) => b.cert)
    .filter((c): c is forge.pki.Certificate => Boolean(c));

  if (certs.length === 0) {
    throw new Error('Nenhum certificado público encontrado dentro do arquivo .pfx.');
  }

  // Escolhe o certificado folha (correspondente à chave privada quando disponível)
  const rsaKey = keyBag.key as forge.pki.rsa.PrivateKey;
  const leafCert =
    certs.find((c) => {
      const pub = c.publicKey as forge.pki.rsa.PublicKey;
      return pub?.n && rsaKey?.n && pub.n.toString(16) === rsaKey.n.toString(16);
    }) ??
    certs.find((c) => {
      const bc = c.getExtension('basicConstraints') as { cA?: boolean } | null;
      return !bc?.cA;
    }) ??
    certs[0];

  const orderedCerts = [leafCert, ...certs.filter((c) => c !== leafCert)];
  const privateKeyPem = forge.pki.privateKeyToPem(keyBag.key);
  const certificatePem = forge.pki.certificateToPem(leafCert);
  const certificateChainPem = orderedCerts
    .map((c) => forge.pki.certificateToPem(c))
    .join('\n');

  const certificateBase64Der = certificatePem
    .replace(/-----BEGIN CERTIFICATE-----/g, '')
    .replace(/-----END CERTIFICATE-----/g, '')
    .replace(/\s+/g, '');

  const cnAttr = leafCert.subject.attributes.find(
    (a) => a.shortName === 'CN' || a.name === 'commonName'
  );
  const subjectCn = String(cnAttr?.value ?? '');
  let cnpjFromCert: string | null = subjectCn.match(/(\d{14})/)?.[1] ?? null;

  // Fallback 1: outros atributos do Subject (ex.: serialNumber / OU)
  if (!cnpjFromCert) {
    for (const attr of leafCert.subject.attributes) {
      const m = String(attr?.value ?? '').match(/\b(\d{14})\b/);
      if (m) {
        cnpjFromCert = m[1];
        break;
      }
    }
  }

  // Fallback 2: OID ICP-Brasil de CNPJ (2.16.76.1.3.3) dentro de subjectAltName (otherName)
  if (!cnpjFromCert) {
    try {
      const sanExt = leafCert.getExtension('subjectAltName') as
        | { altNames?: Array<{ type?: number; value?: unknown }> }
        | null;
      const oidBytes = forge.asn1.oidToDer('2.16.76.1.3.3').getBytes();
      const searchAsn1 = (node: forge.asn1.Asn1): string | null => {
        const val = node.value;
        if (typeof val === 'string') {
          const m = val.match(/\d{14}/);
          if (m) return m[0];
        } else if (Array.isArray(val)) {
          for (const child of val) {
            const found = searchAsn1(child);
            if (found) return found;
          }
        }
        return null;
      };
      for (const alt of sanExt?.altNames ?? []) {
        if (alt.type === 0 && alt.value) {
          const raw =
            typeof alt.value === 'string'
              ? alt.value
              : JSON.stringify(alt.value);
          if (raw.includes('2.16.76.1.3.3') || raw.includes(oidBytes)) {
            if (typeof alt.value === 'object') {
              const found = searchAsn1(alt.value as forge.asn1.Asn1);
              if (found) {
                cnpjFromCert = found;
                break;
              }
            }
            const m = raw.match(/\d{14}/);
            if (m) {
              cnpjFromCert = m[0];
              break;
            }
          }
        }
      }
    } catch {
      // Se não conseguir ler SAN, segue sem bloquear por leitura opcional
    }
  }

  const validFrom = leafCert.validity.notBefore;
  const validUntil = leafCert.validity.notAfter;
  const isExpired = validUntil.getTime() < Date.now();

  return {
    privateKeyPem,
    certificatePem,
    certificateChainPem,
    certificateBase64Der,
    subjectCn,
    cnpjFromCert,
    validFrom,
    validUntil,
    isExpired,
  };
}

export function signXmlEnveloped(
  xml: string,
  referenceTag: 'infDPS' | 'infPedReg',
  cert: ParsedPfx
): string {
  const sig = new SignedXml({
    privateKey: cert.privateKeyPem,
    publicCert: cert.certificatePem,
    signatureAlgorithm: 'http://www.w3.org/2001/04/xmldsig-more#rsa-sha256',
    canonicalizationAlgorithm: 'http://www.w3.org/TR/2001/REC-xml-c14n-20010315',
    getKeyInfoContent: () =>
      `<X509Data><X509Certificate>${cert.certificateBase64Der}</X509Certificate></X509Data>`,
  });

  sig.addReference({
    xpath: `//*[local-name(.)='${referenceTag}']`,
    digestAlgorithm: 'http://www.w3.org/2001/04/xmlenc#sha256',
    transforms: [
      'http://www.w3.org/2000/09/xmldsig#enveloped-signature',
      'http://www.w3.org/TR/2001/REC-xml-c14n-20010315',
    ],
  });

  const parentTag = referenceTag === 'infDPS' ? 'DPS' : 'pedRegEvento';
  sig.computeSignature(xml, {
    location: {
      reference: `//*[local-name(.)='${parentTag}']`,
      action: 'append',
    },
  });

  return sig.getSignedXml();
}
