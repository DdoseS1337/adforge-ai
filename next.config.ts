import type { NextConfig } from 'next';

const config: NextConfig = {
  allowedDevOrigins: ['127.0.0.1', 'localhost'],
  poweredByHeader: false,
  // Рушій малювання це готова програма під кожну систему: збирати її разом із кодом не можна.
  serverExternalPackages: ['@napi-rs/canvas'],
  // Корінь вказуємо явно: у теках вище можуть лежати чужі lock-файли, і Next узяв би їх за корінь.
  turbopack: { root: import.meta.dirname },
  // Правила для агентів ведемо самі, тож Next не має створювати й дописувати AGENTS.md.
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default config;
