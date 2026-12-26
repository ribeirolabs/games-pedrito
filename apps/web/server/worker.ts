import { createRoomObject, worker } from '@ribeirolabs/multiplayer/server';
import { game } from '../src/room.ts';

export default worker;

export class Room extends createRoomObject(game) {}
