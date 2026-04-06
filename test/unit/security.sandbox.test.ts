/**
 * Security: H3 — vm.Script sandbox escape
 *
 * Node.js vm module is NOT a true sandbox. Attackers can escape it via the
 * prototype chain. Red phase: these escapes currently succeed.
 */
import { expect } from 'chai';
import { Sandbox } from '../../src/utils/sandbox.js';

describe('Security – H3: vm.Script sandbox must block prototype-chain escape', () => {
  it('should NOT allow access to process via this.constructor.constructor escape', () => {
    // Classic vm escape: reach process through Function constructor
    const escapeCode = `this.constructor.constructor('return process')().env.PATH`;
    expect(
      () => Sandbox.run(escapeCode),
      'prototype-chain escape to process must be blocked'
    ).to.throw();
  });

  it('should NOT allow access to process via contextified object prototype', () => {
    const escapeCode = `
      const obj = {};
      const fn = obj.__proto__.constructor.constructor('return process');
      fn().env.HOME
    `;
    expect(() => Sandbox.run(escapeCode)).to.throw();
  });

  it('should NOT expose process in sandbox scope', () => {
    expect(() => Sandbox.run('process.env')).to.throw();
  });

  it('should NOT expose require in sandbox scope', () => {
    expect(() => Sandbox.run('require("child_process")')).to.throw();
  });

  it('should NOT expose global/globalThis in sandbox scope', () => {
    // global.process should not be reachable
    expect(() => Sandbox.run('globalThis.process.env')).to.throw();
  });

  it('should still execute safe code after hardening', () => {
    const result = Sandbox.run('Math.max(1, 2, 3)');
    expect(result).to.equal(3);
  });
});

describe('Security – M3: sandbox must block bracket-notation prototype escape', () => {
  it('should block this["constructor"] bracket-notation escape', () => {
    const escapeCode = `this["constructor"]["constructor"]("return process")().env.PATH`;
    expect(() => Sandbox.run(escapeCode)).to.throw();
  });

  it('should block ["__proto__"] bracket-notation escape', () => {
    const escapeCode = `({})["\x5f\x5fproto\x5f\x5f"]["constructor"]["constructor"]("return process")().env.HOME`;
    expect(() => Sandbox.run(escapeCode)).to.throw();
  });

  it('should block string-concatenation escape attempt on constructor', () => {
    const escapeCode = `this["con" + "structor"]["con" + "structor"]("return process")()`;
    expect(() => Sandbox.run(escapeCode)).to.throw();
  });

  it('should still allow normal bracket property access on safe objects', () => {
    const result = Sandbox.run('Math["max"](4, 5, 6)');
    expect(result).to.equal(6);
  });
});
