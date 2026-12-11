import { beforeEach, describe, expect, it } from 'vitest';

import { SensitiveQueryLoggerFilter } from '../../src';

const REDACTED: string = '>>> REDACTED <<<';

describe('SensitiveQueryLoggerFilter', () => {
  let filter: SensitiveQueryLoggerFilter;

  beforeEach(() => {
    filter = new SensitiveQueryLoggerFilter();
  });

  it.each([
    [
      'password query on a URL',
      'https://auth.example.test/token?grant_type=password&username=alice&password=PLACEHOLDER_PASSWORD',
      `https://auth.example.test/token?grant_type=password&username=alice&password=${REDACTED}`,
    ],
    [
      'access_token query',
      'https://api.example.test/billtos/42?access_token=PLACEHOLDER_ACCESS_TOKEN',
      `https://api.example.test/billtos/42?access_token=${REDACTED}`,
    ],
    [
      'apiKey query',
      'https://api.example.test/billtos/42?apiKey=PLACEHOLDER_API_KEY',
      `https://api.example.test/billtos/42?apiKey=${REDACTED}`,
    ],
    [
      'client_secret in a form body string',
      'grant_type=client_credentials&client_id=app&client_secret=PLACEHOLDER_CLIENT_SECRET',
      `grant_type=client_credentials&client_id=app&client_secret=${REDACTED}`,
    ],
    [
      'refresh_token query',
      'grant_type=refresh_token&refresh_token=PLACEHOLDER_REFRESH_TOKEN',
      `grant_type=refresh_token&refresh_token=${REDACTED}`,
    ],
  ])('redacts %s in place', (_label: string, input: string, expected: string) => {
    expect(filter.redact({ fieldName: 'url', value: input })).toBe(expected);
    expect(filter.redact({ value: input })).toBe(expected);
  });

  it('redacts Authorization Bearer tokens in header-shaped strings', () => {
    const input: string = 'Authorization: Bearer PLACEHOLDER_TOKEN';
    expect(filter.redact({ fieldName: 'headers', value: input })).toBe(
      `Authorization: Bearer ${REDACTED}`,
    );
  });

  it('redacts Authorization Bearer tokens in JSON-shaped header dumps', () => {
    const input: string = '{"Authorization":"Bearer PLACEHOLDER_TOKEN"}';
    expect(filter.redact({ value: input })).toBe(
      `{"Authorization":"Bearer ${REDACTED}"}`,
    );
  });

  it('redacts Authorization Basic tokens in header form', () => {
    const input: string = 'Authorization: Basic PLACEHOLDER_BASIC';
    expect(filter.redact({ value: input })).toBe(`Authorization: Basic ${REDACTED}`);
  });

  it('redacts authorization= values via the query path', () => {
    const input: string = 'authorization=Basic%20PLACEHOLDER_BASIC';
    expect(filter.redact({ value: input })).toBe(`authorization=${REDACTED}`);
  });

  it('redacts authorization=Bearer through the query delimiter path', () => {
    const input: string = 'ok=1&authorization=Bearer PLACEHOLDER_TOKEN avid=av_1';
    expect(filter.redact({ value: input })).toBe(`ok=1&authorization=${REDACTED}`);
  });

  it('redacts unencoded Token and DPoP schemes through the query delimiter path', () => {
    expect(filter.redact({ value: 'authorization=Token PLACEHOLDER_TOKEN' })).toBe(
      `authorization=${REDACTED}`,
    );
    expect(filter.redact({ value: '?ok=1&authorization=DPoP PLACEHOLDER_DPOP' })).toBe(
      `?ok=1&authorization=${REDACTED}`,
    );
  });

  it('keeps prose that mentions password without a query assignment', () => {
    const value: string = 'Customer asked to reset their password';
    expect(filter.redact({ fieldName: 'msg', value })).toBe(value);
  });

  it('redacts password= after whitespace in a free-form message', () => {
    const input: string = 'login failed password=PLACEHOLDER_PASSWORD avid=av_1';
    expect(filter.redact({ fieldName: 'msg', value: input })).toBe(
      `login failed password=${REDACTED} avid=av_1`,
    );
  });

  it.each([
    ['password =SECRET1', `password =${REDACTED}`],
    ['https://h/x?password =SECRET2', `https://h/x?password =${REDACTED}`],
    ['a=1&client_secret =SECRET3', `a=1&client_secret =${REDACTED}`],
    ['login password =SECRET4', `login password =${REDACTED}`],
    ['password = SECRET5', `password = ${REDACTED}`],
    ['hdr authorization = Bearer SECRET6 ok=1', `hdr authorization = ${REDACTED} ok=1`],
  ])('redacts spaced = form %j', (input: string, expected: string) => {
    expect(filter.redact({ value: input })).toBe(expected);
  });

  it.each([
    ['api key=SECRET1', `api key=${REDACTED}`],
    ['?api key=SECRET2', `?api key=${REDACTED}`],
    ['https://h/x?ok=1&api key=SECRET3&page=2', `https://h/x?ok=1&api key=${REDACTED}&page=2`],
    ['https://h/x#api key=SECRET4', `https://h/x#api key=${REDACTED}`],
    ['private key=SECRET5', `private key=${REDACTED}`],
    ['account number=SECRET6', `account number=${REDACTED}`],
    ['security code = SECRET7', `security code = ${REDACTED}`],
  ])('redacts spaced compound query name %j', (input: string, expected: string) => {
    expect(filter.redact({ value: input })).toBe(expected);
  });

  it('still redacts a nested ?secret= after a multi-word prose name', () => {
    expect(filter.redact({ value: 'failed payload=foo bar?client_secret=SECRET baz' })).toBe(
      `failed payload=foo bar?client_secret=${REDACTED}`,
    );
  });

  it.each([
    ['failed payload=client_secret =SECRET', `failed payload=client_secret =${REDACTED}`],
    ['failed payload=api key=SECRET', `failed payload=api key=${REDACTED}`],
    ['failed payload=authorization=Bearer SECRET username=alice', `failed payload=authorization=${REDACTED}`],
    ['failed payload=authorization=Token SECRET username=alice', `failed payload=authorization=${REDACTED}`],
  ])('redacts a secret that leads the value of a multi-word prose name %j', (input: string, expected: string) => {
    expect(filter.redact({ value: input })).toBe(expected);
  });

  it.each([
    ['failed payload=passphrase=correct horse battery', `failed payload=passphrase=${REDACTED}`],
    ['failed payload=client_secret=sekret private key=SUPER', `failed payload=client_secret=${REDACTED}`],
    ['failed payload=client_secret=sekret api key=SUPER', `failed payload=client_secret=${REDACTED}`],
    ['failed payload=client_secret=sekret account number=SUPER', `failed payload=client_secret=${REDACTED}`],
    ['failed payload=client_secret=sekret security code=SUPER', `failed payload=client_secret=${REDACTED}`],
    ['failed payload=passphrase=correct horse battery&ok=1', `failed payload=passphrase=${REDACTED}&ok=1`],
    [
      'failed payload=client_secret=sekret&private key=SUPER',
      `failed payload=client_secret=${REDACTED}&private key=${REDACTED}`,
    ],
  ])('redacts a multi-word prose name\'s nested secret through & or # %j', (input: string, expected: string) => {
    for (const fieldName of ['msg', 'url'] as const) {
      expect(filter.redact({ fieldName, value: input })).toBe(expected);
    }
  });

  it.each([
    ['user note=password= SECRET', `user note=password= ${REDACTED}`],
    ['note url=https://h/x?password= SECRET', `note url=https://h/x?password= ${REDACTED}`],
    ['a=b c=https://h?password= SECRET', `a=b c=https://h?password= ${REDACTED}`],
  ])('redacts a nested secret after spaces with one sentinel %j', (input: string, expected: string) => {
    expect(filter.redact({ value: input })).toBe(expected);
  });

  it.each([
    ['paging nextToken=eyJhIjoxfQ== access_token=SECRET', `paging nextToken=eyJhIjoxfQ== access_token=${REDACTED}`],
    ['x cursor=abc==\npassword=SECRET', `x cursor=abc==\npassword=${REDACTED}`],
    ['x a=b?= password=SECRET', `x a=b?= password=${REDACTED}`],
    ['x a=b= = password=SECRET', `x a=b= = password=${REDACTED}`],
    ['x a=c==d=  password=SECRET', `x a=c==d=  password=${REDACTED}`],
  ])('redacts a free-form secret after a value with a stray = %j', (input: string, expected: string) => {
    expect(filter.redact({ value: input })).toBe(expected);
  });

  it('redacts in linear time across long whitespace runs', () => {
    const input: string = `?${' '.repeat(50_000)}x`;
    const started: number = performance.now();
    expect(filter.redact({ value: input })).toBe(input);
    expect(performance.now() - started).toBeLessThan(250);
  });

  it('keeps spaced = text intact for non-sensitive names', () => {
    const input: string = 'retry count = 3 at ?page =2&sort= asc';
    expect(filter.redact({ value: input })).toBe(input);
  });

  it('keeps a Bearer scheme and its token covered for a sensitive free-form name', () => {
    expect(filter.redact({ value: 'login password=Bearer SECRETTOK' })).toBe(
      `login password=${REDACTED}`,
    );
  });

  it.each([
    ['issued token_type = Bearer access_token=SECRET', `issued token_type = Bearer access_token=${REDACTED}`],
    ['issued token_type=Bearer access_token=SECRET', `issued token_type=Bearer access_token=${REDACTED}`],
    ['x auth = Bearer access_token=SECRET y', `x auth = Bearer access_token=${REDACTED} y`],
    ['x auth= Bearer access_token=SECRET', `x auth= Bearer access_token=${REDACTED}`],
    ['x grant = Basic client_secret=SECRET', `x grant = Basic client_secret=${REDACTED}`],
    ['x token_type = Bearer password =SECRET', `x token_type = Bearer password =${REDACTED}`],
    ['x token_type = Bearer client_secret= SECRET', `x token_type = Bearer client_secret= ${REDACTED}`],
    ['x token_type=Bearer password=Bearer SECRET', `x token_type=Bearer password=${REDACTED}`],
    ['x note = password = SECRET', `x note = password = ${REDACTED}`],
  ])('redacts a secret that follows a non-sensitive free-form value %j', (input: string, expected: string) => {
    expect(filter.redact({ value: input })).toBe(expected);
  });

  it.each([
    ['x-api-key', 'https://api.example.test/x?x-api-key=PLACEHOLDER_X_API_KEY&ok=1'],
    ['client-secret', 'https://api.example.test/x?client-secret=PLACEHOLDER_CLIENT_SECRET&ok=1'],
    ['pwd', 'https://api.example.test/x?pwd=PLACEHOLDER_PWD&ok=1'],
    ['pass', 'https://api.example.test/x?pass=PLACEHOLDER_PASS&ok=1'],
    ['pw', 'https://api.example.test/x?pw=PLACEHOLDER_PW&ok=1'],
    ['auth_token', 'https://api.example.test/x?auth_token=PLACEHOLDER_AUTH_TOKEN&ok=1'],
    ['private_key', 'https://api.example.test/x?private_key=PLACEHOLDER_PRIVATE_KEY&ok=1'],
    ['user_password', 'https://api.example.test/x?user_password=PLACEHOLDER_USER_PASSWORD&ok=1'],
    [
      'X-Amz-Security-Token',
      'https://s3.example.test/o?X-Amz-Security-Token=PLACEHOLDER_AMZ_TOKEN&ok=1',
    ],
    [
      'X-Amz-Credential',
      'https://s3.example.test/o?X-Amz-Credential=PLACEHOLDER_AMZ_CRED&ok=1',
    ],
    [
      'X-Amz-Signature',
      'https://s3.example.test/o?X-Amz-Signature=PLACEHOLDER_AMZ_SIG&ok=1',
    ],
  ])('redacts normalized query name %s under url/msg/message', (name: string, input: string) => {
    const expected: string = input.replace(new RegExp(`${name}=[^&]+`, 'i'), `${name}=${REDACTED}`);
    for (const fieldName of ['url', 'msg', 'message'] as const) {
      expect(filter.redact({ fieldName, value: input })).toBe(expected);
    }
  });

  it('leaves bare key= query values intact', () => {
    const input: string = 'https://api.example.test/x?key=foreign_id&ok=1';
    expect(filter.redact({ fieldName: 'url', value: input })).toBe(input);
  });

  it('redacts nested query secrets inside a non-sensitive outer value', () => {
    const input: string
      = 'https://app.example.test/cb?redirect=https://idp.example.test/oauth?client_secret=PLACEHOLDER_NESTED&ok=1';
    expect(filter.redact({ fieldName: 'url', value: input })).toBe(
      `https://app.example.test/cb?redirect=https://idp.example.test/oauth?client_secret=${REDACTED}&ok=1`,
    );
  });

  it.each([
    'calling url=https://x.example.test?client_secret=PLACEHOLDER_NESTED now',
    'hdr authorization=https://x.example.test?client_secret=PLACEHOLDER_NESTED now',
    'login password=x?client_secret=PLACEHOLDER_NESTED now',
  ])('redacts nested secrets in free-form %j with one intact sentinel', (input: string) => {
    const out: string = String(filter.redact({ fieldName: 'msg', value: input }));
    expect(out).not.toContain('PLACEHOLDER_NESTED');
    const outside: string[] = out.split(REDACTED);
    expect(outside).toHaveLength(2);
    expect(outside.join('')).not.toContain('REDACTED');
  });

  it('redacts embedded client_secret= under a non-sensitive free-form label', () => {
    const input: string = 'failed payload=client_secret=PLACEHOLDER_SECRET username=alice';
    expect(filter.redact({ fieldName: 'msg', value: input })).toBe(
      `failed payload=client_secret=${REDACTED}`,
    );
  });

  it('keeps a raw ? inside a sensitive value fully redacted', () => {
    expect(filter.redact({ value: 'https://h/login?password=ab?TAIL&ok=1' })).toBe(
      `https://h/login?password=${REDACTED}&ok=1`,
    );
    expect(filter.redact({ value: 'login password=ab?TAIL done' })).toBe(
      `login password=${REDACTED} done`,
    );
  });

  it('redacts multi-word secrets through the query delimiter path', () => {
    expect(filter.redact({ value: 'passphrase=correct horse battery&ok=1' })).toBe(
      `passphrase=${REDACTED}&ok=1`,
    );
  });

  it('redacts free-form authorization=Token and DPoP without swallowing later secrets', () => {
    expect(filter.redact({ value: 'hdr authorization=Token PLACEHOLDER_TOKEN ok=1' })).toBe(
      `hdr authorization=${REDACTED} ok=1`,
    );
    expect(filter.redact({ value: 'hdr authorization=DPoP PLACEHOLDER_DPOP ok=1' })).toBe(
      `hdr authorization=${REDACTED} ok=1`,
    );
    expect(filter.redact({ value: 'issued token_type=DPoP access_token=PLACEHOLDER_AT' })).toBe(
      `issued token_type=DPoP access_token=${REDACTED}`,
    );
  });

  it('redacts free-form authorization values that contain >>>', () => {
    expect(filter.redact({ value: 'hdr authorization=PLACEHOLDER_TOKEN>>>evil ok=1' })).toBe(
      `hdr authorization=${REDACTED} ok=1`,
    );
  });

  it('redacts embedded secrets even when the outer value also contains ?', () => {
    const input: string = 'note see?docs payload=client_secret=PLACEHOLDER_SECRET';
    expect(filter.redact({ value: input })).toBe(
      `note see?docs payload=client_secret=${REDACTED}`,
    );
  });

  it('redacts embedded secrets when the secret value itself contains ?', () => {
    const input: string = 'failed payload=client_secret=ab?TAIL username=alice';
    expect(filter.redact({ value: input })).toBe(
      `failed payload=client_secret=${REDACTED}`,
    );
  });

  it('redacts secrets nested under two non-sensitive free-form labels when the value contains ?', () => {
    const input: string = 'failed payload=form=client_secret=ab?TAIL username=alice';
    expect(filter.redact({ value: input })).toBe(
      `failed payload=form=client_secret=${REDACTED}`,
    );
  });

  it('keeps grant_type=password as a non-sensitive name with password as the value', () => {
    const input: string = 'grant_type=password&username=alice&password=PLACEHOLDER_PASSWORD';
    expect(filter.redact({ fieldName: 'body', value: input })).toBe(
      `grant_type=password&username=alice&password=${REDACTED}`,
    );
  });

  it.each([404, true, null, undefined, { password: 'x' }])(
    'leaves non-string value %j unchanged',
    (value: unknown) => {
      expect(filter.redact({ fieldName: 'url', value })).toBe(value);
    },
  );
});
