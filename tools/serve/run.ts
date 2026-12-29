/** 用法：GAME_PASSWORD=密码 pnpm serve [端口] [目录] */
import { createGameServer } from './server.ts';

const [port = '8900', root = 'dist'] = process.argv.slice(2);
const password = process.env.GAME_PASSWORD;
if (!password) throw new Error('GAME_PASSWORD is not set');
createGameServer(root, password).listen(Number(port), () => {
  console.log(`Serving ${root} on port ${port}`);
});
