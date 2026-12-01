import { loadEnvConfig } from "@next/env";

loadEnvConfig(process.cwd());

export function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not configured. Run npm run setup first.`);
  return value;
}

export function delay(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}
