import { describe, expect, it } from 'vitest';
import { resolvePgConnection } from '../src/client';
import { RDS_CA_BUNDLE } from '../src/rds-ca';

const HOST = 'postgres://app:pw@db.example.eu-central-1.rds.amazonaws.com:5432/propforce';

describe('resolvePgConnection', () => {
  it('uses the bundled RDS CAs and strict verification for sslmode=verify-full', () => {
    const r = resolvePgConnection(`${HOST}?sslmode=verify-full`);
    expect(r.ssl).toEqual({ ca: RDS_CA_BUNDLE, rejectUnauthorized: true });
    expect(r.connectionString).not.toContain('sslmode');
    expect(r.connectionString).toContain('db.example.eu-central-1.rds.amazonaws.com');
  });

  it('leaves other modes and explicit sslrootcert untouched', () => {
    for (const url of [
      `${HOST}?sslmode=no-verify`,
      `${HOST}?sslmode=verify-full&sslrootcert=/x.pem`,
      HOST,
    ]) {
      expect(resolvePgConnection(url)).toEqual({ connectionString: url });
    }
  });

  it('bundles the eu-central-1 and me-central-1 RDS roots', () => {
    expect(RDS_CA_BUNDLE.match(/BEGIN CERTIFICATE/g)).toHaveLength(6);
  });
});
