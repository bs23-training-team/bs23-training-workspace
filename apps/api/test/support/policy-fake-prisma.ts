import { randomUUID } from 'node:crypto';
import { FakePrisma } from './identity-fake-prisma.js';

// An in-memory stand-in for the policy tables, used only by tests. It copies the two database rules that
// matter (unique [workspaceId, version] and one ACTIVE version per workspace) and rolls back a failed
// $transaction. The real database is checked in policy.e2e-spec.ts.

type Row = Record<string, unknown>;
type Where = Record<string, unknown>;

const uniqueViolation = () => Object.assign(new Error('Unique constraint failed'), { code: 'P2002' });

const matches = (row: Row, where: Where = {}) => Object.entries(where).every(([key, value]) => row[key] === value);
const pick = (row: Row, select?: Record<string, boolean>) => {
  if (!select) return { ...row };
  return Object.fromEntries(Object.entries(select).filter(([, on]) => on).map(([key]) => [key, row[key]]));
};

export class PolicyFakePrisma extends FakePrisma {
  versions: Row[] = [];
  files: Row[] = [];
  failFilePut = false;

  private checkRules(row: Row, others: Row[]) {
    if (others.some((o) => o !== row && o['workspaceId'] === row['workspaceId'] && o['version'] === row['version'])) throw uniqueViolation();
    if (row['status'] === 'ACTIVE' && others.some((o) => o !== row && o['workspaceId'] === row['workspaceId'] && o['status'] === 'ACTIVE')) {
      throw uniqueViolation();
    }
    if (row['status'] !== 'DRAFT' && (!row['publishedAt'] || !row['publishedById'])) throw new Error('chk_policy_version_published');
  }

  policyVersion = {
    aggregate: async ({ where }: { where: Where }) => {
      const versions = this.versions.filter((r) => matches(r, where)).map((r) => r['version'] as number);
      return { _max: { version: versions.length ? Math.max(...versions) : null } };
    },
    create: async ({ data, select }: { data: Row; select?: Record<string, boolean> }) => {
      const now = new Date();
      const row: Row = { id: randomUUID(), publishedById: null, publishedAt: null, createdAt: now, updatedAt: now, ...data };
      this.checkRules(row, this.versions);
      this.versions.push(row);
      return pick(row, select);
    },
    findFirst: async ({ where, select }: { where: Where; select?: Record<string, boolean> }) => {
      const row = this.versions.find((r) => matches(r, where));
      return row ? pick(row, select) : null;
    },
    findUniqueOrThrow: async ({ where, select }: { where: Where; select?: Record<string, boolean> }) => {
      const row = this.versions.find((r) => matches(r, where));
      if (!row) throw new Error('not found');
      return pick(row, select);
    },
    findMany: async ({ where, select, take }: { where: Where; select?: Record<string, boolean>; take?: number }) =>
      this.versions
        .filter((r) => matches(r, where))
        .sort((a, b) => (b['version'] as number) - (a['version'] as number))
        .slice(0, take)
        .map((r) => pick(r, select)),
    updateMany: async ({ where, data }: { where: Where; data: Row }) => {
      const rows = this.versions.filter((r) => matches(r, where));
      for (const row of rows) {
        const next = { ...row, ...data, updatedAt: new Date() };
        this.checkRules(next, this.versions.filter((o) => o !== row));
        Object.assign(row, next);
      }
      return { count: rows.length };
    },
    deleteMany: async ({ where }: { where: Where }) => {
      const before = this.versions.length;
      this.versions = this.versions.filter((r) => !matches(r, where));
      return { count: before - this.versions.length };
    },
  };

  policyFile = {
    create: async ({ data }: { data: Row }) => {
      if (this.failFilePut) throw new Error('storage down');
      this.files.push({ id: randomUUID(), ...data });
      return data;
    },
    findFirst: async ({ where }: { where: Where }) => {
      const row = this.files.find((r) => matches(r, where));
      return row ? { data: row['data'] } : null;
    },
  };

  async $transaction<T>(fn: (tx: this) => Promise<T>): Promise<T> {
    const versions = this.versions.map((r) => ({ ...r }));
    const files = [...this.files];
    try {
      return await fn(this);
    } catch (error) {
      this.versions = versions;
      this.files = files;
      throw error;
    }
  }

  activeCount(workspaceId: string): number {
    return this.versions.filter((r) => r['workspaceId'] === workspaceId && r['status'] === 'ACTIVE').length;
  }
}
