
export class SafeIntegerUtil {

  private constructor() {}

  // =====================================
  // 1. SAFE INTEGER VALIDATION
  // =====================================

  static isSafeInteger(value: unknown): value is number {

    return typeof value === 'number' &&
      Number.isSafeInteger(value);

  }

  // =====================================
  // 2. VERSION VALIDATION
  // =====================================

  static isValidVersion(value: unknown): value is number {

    return this.isSafeInteger(value) &&
      value >= 0;

  }

  // =====================================
  // 3. RANDOM SEED VALIDATION
  // =====================================

  static isValidRandomSeed(value: unknown): value is number {

    return this.isSafeInteger(value);

  }

  // =====================================
  // 4. GENERATE SAFE RANDOM SEED
  // =====================================

  static generateRandomSeed(): number {

    const values = new Uint32Array(2);

    globalThis.crypto.getRandomValues(values);

    const high = values[0] & 0x001FFFFF;

    const low = values[1];

    return high * 0x100000000 + low;

  }

  // =====================================
  // 5. RESOLVE RANDOM SEED
  // =====================================

  static resolveRandomSeed(
    value?: number | null
  ): number {

    if (value == null) {

      return this.generateRandomSeed();

    }

    if (!this.isValidRandomSeed(value)) {

      throw new Error(
        'Random seed must be a safe integer.'
      );

    }

    return value;

  }

}
