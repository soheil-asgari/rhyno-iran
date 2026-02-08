module.exports = {
  apps: [
    {
      name: "rhyno-finance",
      cwd: "C:/Users/Administrator/Documents/rhyno-main1",
      // استفاده از مسیر مستقیم نود
      interpreter: "C:/Program Files/nodejs/node.exe",
      // ارسال آرگومان‌های بهینه‌سازی شبکه به خودِ Node
      node_args: "--dns-result-order=ipv4first",
      script: "node_modules/next/dist/bin/next",
      args: "start -H 0.0.0.0 -p 3000",
      watch: false,
      env: {
        NODE_ENV: "production",
      },
    },
  ],
};