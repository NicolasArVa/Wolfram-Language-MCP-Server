module.exports = {
  apps: [
    {
      name: 'wl-mcp-server',
      script: 'build/index.js',
      env: { PORT: 3000 }
    },
    {
      name: 'test-wl-mcp-server',
      script: 'build/index.js',
      env: { PORT: 3001 }
    }
  ]
};