import fs from 'fs/promises';
import path from 'path';
import os from 'os';
import dotenv from 'dotenv';

// Load .env once at module initialisation. Dotenv skips vars already present
// in the environment, so this never overwrites values set by the shell or CI.
dotenv.config({ quiet: true });

export interface N8mConfig {
  n8nUrl?: string;
  n8nKey?: string;
  aiKey?: string;
  aiProvider?: string;
  aiModel?: string;
  aiBaseUrl?: string;
}

export class ConfigManager {
  private static configDir = path.join(os.homedir(), '.n8m');
  private static configFile = path.join(os.homedir(), '.n8m', 'config.json');

  private static async loadFile(): Promise<N8mConfig> {
    try {
      const data = await fs.readFile(this.configFile, 'utf-8');
      return JSON.parse(data);
    } catch {
      return {};
    }
  }

  static async load(): Promise<N8mConfig> {
    const fileConfig = await this.loadFile();

    // Env vars (including .env in cwd) take priority over file config.
    return {
      n8nUrl: process.env.N8N_API_URL || fileConfig.n8nUrl,
      n8nKey: process.env.N8N_API_KEY || fileConfig.n8nKey,
      aiKey: process.env.AI_API_KEY || fileConfig.aiKey,
      aiProvider: process.env.AI_PROVIDER || fileConfig.aiProvider,
      aiModel: process.env.AI_MODEL || fileConfig.aiModel,
      aiBaseUrl: process.env.AI_BASE_URL || fileConfig.aiBaseUrl,
    };
  }

  static async save(config: Partial<N8mConfig>): Promise<void> {
    await fs.mkdir(this.configDir, { recursive: true });
    const existing = await this.loadFile();
    const merged = { ...existing, ...config };
    await fs.writeFile(this.configFile, JSON.stringify(merged, null, 2), { mode: 0o600 });
  }

  static async clear(): Promise<void> {
    await fs.writeFile(this.configFile, JSON.stringify({}, null, 2), { mode: 0o600 });
  }
}
