import { APIServer } from './server';
import { ConfigLoader } from './config';

async function main() {
  try {
    console.log('🔍 Starting NestJS API Scanner Server...');
    
    // Load configuration
    const config = ConfigLoader.getInstance();
    console.log('⚙️  Configuration loaded successfully');
    
    // Create and start the server
    const server = new APIServer();
    await server.start();
    
  } catch (error) {
    console.error('❌ Failed to start server:', error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}

// Handle graceful shutdown
process.on('SIGINT', () => {
  console.log('\n🛑 Shutting down server gracefully...');
  process.exit(0);
});

process.on('SIGTERM', () => {
  console.log('\n🛑 Shutting down server gracefully...');
  process.exit(0);
});

main().catch((error) => {
  console.error('❌ Unhandled error:', error);
  process.exit(1);
});