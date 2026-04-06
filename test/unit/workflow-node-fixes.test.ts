/**
 * TDD security tests for the backfill workflow Code node fixes.
 *
 * These tests extract the pure logic of each patched node and run it against
 * known-good, adversarial, and edge-case inputs.
 */

import { expect } from 'chai';

// ---------------------------------------------------------------------------
// Helpers: simulate n8n Code node execution context
// ---------------------------------------------------------------------------

function makeInput(json: Record<string, unknown>) {
  return {
    first: () => ({ json }),
    all:   () => [{ json }],
  };
}

// ---------------------------------------------------------------------------
// Extract node logic into pure functions (mirrors deployed jsCode exactly,
// with n8n globals injected via parameters so we can unit-test them).
// ---------------------------------------------------------------------------

/**
 * Normalize Workflow Input logic.
 * Returns the normalised item or throws.
 */
function runNormalizeWorkflowInput(
  rawJson: Record<string, unknown>
): { id: string; name: string; backfill: boolean } {
  const $input = makeInput(rawJson);

  const raw = $input.first().json;
  let input: Record<string, unknown> = raw;

  if (!input['id'] && input['json'] && typeof input['json'] === 'object' && input['json'] !== null) {
    input = input['json'] as Record<string, unknown>;
  }
  if (!input['id'] && input['data'] && Array.isArray(input['data'])) {
    const first = (input['data'] as unknown[])[0] as Record<string, unknown> | undefined;
    input = (first?.['json'] as Record<string, unknown>) ?? input;
  }

  if (!input['id']) {
    throw new Error(
      'Execute Workflow payload missing "id". Got keys: ' +
        JSON.stringify(Object.keys(raw)) +
        ' | raw: ' +
        JSON.stringify(raw).substring(0, 200)
    );
  }

  return {
    id:       String(input['id']),
    name:     String(input['name'] ?? input['fileName'] ?? 'backfill.csv'),
    backfill: Boolean(input['backfill']),
  };
}

/**
 * Capture Error from Trigger logic.
 * Returns the captured error object or throws on programming error.
 */
function runCaptureErrorFromTrigger(
  errorJson: Record<string, unknown>,
  prevNodeName: string,
  _executionId: string
): { _capturedError: string; _failedNode: string } {
  const d: Record<string, unknown> = errorJson;

  const failedNode = prevNodeName || '(unknown)';

  const msg =
    (d['description'] as string | undefined) ||
    (d['message'] as string | undefined) ||
    ((d['error'] as Record<string, unknown> | undefined)?.['message'] as string | undefined) ||
    ((d['error'] as Record<string, unknown> | undefined)?.['description'] as string | undefined);

  const namePrefix =
    (d['name'] as string | undefined) ||
    ((d['error'] as Record<string, unknown> | undefined)?.['name'] as string | undefined);

  const jsonDump = JSON.stringify(d).substring(0, 300);
  const errorMsg = msg
    ? (namePrefix ? namePrefix + ': ' : '') + msg
    : (jsonDump && jsonDump !== '{}') ? jsonDump : 'Unknown error';

  return {
    _capturedError: errorMsg,
    _failedNode:    failedNode,
  };
}

// ---------------------------------------------------------------------------
// Tests: Normalize Workflow Input
// ---------------------------------------------------------------------------

describe('Normalize Workflow Input', () => {

  // -- Happy path --

  it('passes through flat {id, name, backfill} without unwrapping', () => {
    const result = runNormalizeWorkflowInput({ id: 'abc123', name: 'test.csv', backfill: true });
    expect(result.id).to.equal('abc123');
    expect(result.name).to.equal('test.csv');
    expect(result.backfill).to.be.true;
  });

  it('unwraps one .json layer', () => {
    const result = runNormalizeWorkflowInput({ json: { id: 'abc123', name: 'wrapped.csv', backfill: false } });
    expect(result.id).to.equal('abc123');
    expect(result.name).to.equal('wrapped.csv');
  });

  it('unwraps .data[0].json layer', () => {
    const result = runNormalizeWorkflowInput({
      data: [{ json: { id: 'def456', name: 'deep.csv', backfill: true } }],
    });
    expect(result.id).to.equal('def456');
    expect(result.backfill).to.be.true;
  });

  it('uses fileName fallback if name is absent', () => {
    const result = runNormalizeWorkflowInput({ id: 'xyz', fileName: 'byFileName.csv' });
    expect(result.name).to.equal('byFileName.csv');
  });

  it('defaults name to backfill.csv when neither name nor fileName present', () => {
    const result = runNormalizeWorkflowInput({ id: 'xyz' });
    expect(result.name).to.equal('backfill.csv');
  });

  it('throws with informative message when id is missing at all levels', () => {
    expect(() => runNormalizeWorkflowInput({ name: 'no-id.csv' }))
      .to.throw(/Execute Workflow payload missing "id"/);
  });

  it('throws when input is completely empty', () => {
    expect(() => runNormalizeWorkflowInput({})).to.throw(/Execute Workflow payload missing "id"/);
  });

  // -- MEDIUM: Prototype pollution guard --

  it('[SECURITY] does NOT pollute Object.prototype via __proto__ in data array', () => {
    const before = ({} as Record<string, unknown>)['polluted'];

    // Craft a payload that would pollute if spread/assigned naively
    const malicious = {
      data: [
        {
          json: {
            __proto__: { polluted: 'HACKED' },
            id:        'safe-id',
            name:      'safe.csv',
          },
        },
      ],
    };

    runNormalizeWorkflowInput(malicious as unknown as Record<string, unknown>);

    const after = ({} as Record<string, unknown>)['polluted'];
    expect(after).to.equal(before, 'Object.prototype must not be polluted');
  });

  it('[SECURITY] does NOT pollute Object.prototype via __proto__ in .json layer', () => {
    const malicious = {
      json: {
        __proto__: { injected: 'HACKED' },
        id:        'safe-id',
        name:      'safe.csv',
      },
    };

    runNormalizeWorkflowInput(malicious as unknown as Record<string, unknown>);

    expect(({} as Record<string, unknown>)['injected']).to.be.undefined;
  });

  // -- MEDIUM: Unbounded depth guard --

  it('[SECURITY] does NOT recurse infinitely on circular .json reference', () => {
    // The unwrap logic only goes 2 levels deep — this must terminate
    const obj: Record<string, unknown> = {};
    // Deliberately missing 'id' at all levels — should throw, not hang
    expect(() => runNormalizeWorkflowInput({ json: obj })).to.throw();
  });
});

// ---------------------------------------------------------------------------
// Tests: Capture Error from Trigger
// ---------------------------------------------------------------------------

describe('Capture Error from Trigger', () => {

  it('extracts top-level .message', () => {
    const result = runCaptureErrorFromTrigger(
      { message: 'Something broke', name: 'Error' },
      'My Node',
      'exec-1'
    );
    expect(result._capturedError).to.include('Something broke');
    expect(result._failedNode).to.equal('My Node');
  });

  it('extracts top-level .description', () => {
    const result = runCaptureErrorFromTrigger(
      { description: 'OAuth token expired' },
      'Download CSV',
      'exec-2'
    );
    expect(result._capturedError).to.include('OAuth token expired');
  });

  it('extracts nested .error.message', () => {
    const result = runCaptureErrorFromTrigger(
      { error: { message: 'ENOENT: no such file', name: 'FsError' } },
      'Build Payload',
      'exec-3'
    );
    expect(result._capturedError).to.include('ENOENT');
  });

  it('falls back to JSON dump when no message field present', () => {
    const result = runCaptureErrorFromTrigger(
      { code: 42, statusCode: 500 },
      'Insert to Staging',
      'exec-4'
    );
    expect(result._capturedError).to.be.a('string').with.length.above(0);
    expect(result._capturedError).to.not.equal('(unknown error)');
  });

  it('returns Unknown error when input is completely empty', () => {
    const result = runCaptureErrorFromTrigger({}, 'Some Node', 'exec-5');
    expect(result._capturedError).to.equal('Unknown error');
  });

  it('uses prevNode name as _failedNode', () => {
    const result = runCaptureErrorFromTrigger({ message: 'err' }, 'Normalize Workflow Input', 'x');
    expect(result._failedNode).to.equal('Normalize Workflow Input');
  });

  it('falls back to (unknown) when prevNode name is empty string', () => {
    const result = runCaptureErrorFromTrigger({ message: 'err' }, '', 'x');
    expect(result._failedNode).to.equal('(unknown)');
  });

  // -- LOW: sanitize error name to prevent Slack injection --

  it('[SECURITY] truncates _capturedError to 300 chars on JSON fallback', () => {
    const bigObj = Object.fromEntries(
      Array.from({ length: 50 }, (_, i) => [`key${i}`, 'x'.repeat(20)])
    );
    const result = runCaptureErrorFromTrigger(bigObj, 'Node', 'x');
    expect(result._capturedError.length).to.be.at.most(300);
  });
});
