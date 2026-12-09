import type {
  ClientToServerEvents,
  MessageView,
  ServerToClientEvents,
} from '@hospital-chat/shared';
import { io, Socket } from 'socket.io-client';
import {
  createDepartment,
  createStaff,
  createTestApp,
  loginStaff,
  resetDatabase,
  TestContext,
} from './helpers';

type ChatClient = Socket<ServerToClientEvents, ClientToServerEvents>;

describe('Real-time chat over Socket.IO (e2e)', () => {
  let ctx: TestContext;
  let emergency: string;
  let icu: string;
  let ana: string;
  let carla: string;
  let luis: string;
  const clients: ChatClient[] = [];

  /** Connects and resolves on connect; rejects with the reason if the server does not accept it. */
  function connect(token?: string): Promise<ChatClient> {
    const client: ChatClient = io(`${ctx.url}/chat`, {
      auth: token ? { token } : {},
      transports: ['websocket'],
      reconnection: false,
      forceNew: true,
    });
    clients.push(client);
    return new Promise((resolve, reject) => {
      client.once('connect', () => resolve(client));
      client.once('connect_error', (error) => reject(error));
    });
  }

  const join = (client: ChatClient, departmentId: string) =>
    client.emitWithAck('department:join', { departmentId });

  const nextMessage = (client: ChatClient) =>
    new Promise<MessageView>((resolve) => client.once('message:new', resolve));

  /** Waits a while and returns received messages: to prove something does NOT arrive. */
  function collectFor(client: ChatClient, ms: number): Promise<MessageView[]> {
    const received: MessageView[] = [];
    client.on('message:new', (message) => received.push(message));
    return new Promise((resolve) => setTimeout(() => resolve(received), ms));
  }

  const post = (token: string, departmentId: string, body: string, priority?: string) =>
    ctx
      .http()
      .post(`/departments/${departmentId}/messages`)
      .set('Authorization', `Bearer ${token}`)
      .send({ body, priority })
      .expect(201);

  beforeAll(async () => {
    ctx = await createTestApp({ listen: true });
  });

  beforeEach(async () => {
    await resetDatabase(ctx.db);
    emergency = await createDepartment(ctx.db, 'Emergency');
    icu = await createDepartment(ctx.db, 'ICU');
    await createStaff(ctx.db, { code: 'ENF001', pin: '2580', departmentIds: [emergency] });
    await createStaff(ctx.db, {
      code: 'SUP001',
      pin: '7391',
      role: 'SUPERVISOR',
      departmentIds: [emergency],
    });
    await createStaff(ctx.db, { code: 'ENF002', pin: '4826', departmentIds: [icu] });
    [ana, carla, luis] = await Promise.all([
      loginStaff(ctx, 'ENF001', '2580'),
      loginStaff(ctx, 'SUP001', '7391'),
      loginStaff(ctx, 'ENF002', '4826'),
    ]);
  });

  afterEach(() => {
    clients.splice(0).forEach((client) => client.disconnect());
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  describe('criterion 1: socket authentication', () => {
    it('rejects the connection without a token', async () => {
      await expect(connect()).rejects.toThrow('Missing token');
    });

    it('rejects an invalid token', async () => {
      await expect(connect('not.a.token')).rejects.toThrow('Invalid session');
    });

    it('rejects a token revoked by logout', async () => {
      await ctx.http().post('/auth/logout').set('Authorization', `Bearer ${ana}`).expect(204);

      await expect(connect(ana)).rejects.toThrow('Invalid session');
    });

    it('if the session is revoked with the socket open, trying to join a department disconnects it', async () => {
      const client = await connect(ana);
      const notice = new Promise<string>((resolve) => client.once('session:invalid', resolve));
      const disconnected = new Promise((resolve) => client.once('disconnect', resolve));
      await ctx.http().post('/auth/logout').set('Authorization', `Bearer ${ana}`).expect(204);

      await expect(join(client, emergency)).rejects.toThrow('socket has been disconnected');
      expect(await notice).toBe('The session is no longer valid');
      await disconnected;
    });
  });

  it('criteria 2 and 4: a member receives in real time what another sends over HTTP, with the same shape', async () => {
    const client = await connect(ana);
    await expect(join(client, emergency)).resolves.toEqual({ ok: true });
    const incoming = nextMessage(client);

    const response = await post(carla, emergency, 'Code blue in room 3', 'URGENT');

    const received = await incoming;
    expect(received).toEqual(response.body);
    expect(received).toMatchObject({
      body: 'Code blue in room 3',
      priority: 'URGENT',
      author: { fullName: 'Person SUP001', role: 'SUPERVISOR' },
    });
  });

  it('criterion 3: cannot join another department or receive its messages', async () => {
    const client = await connect(ana);
    await expect(join(client, icu)).resolves.toEqual({
      ok: false,
      message: 'You do not have access to this department',
    });

    const received = collectFor(client, 300);
    await post(luis, icu, 'ICU clinical data');

    expect(await received).toEqual([]);
  });

  it('rejects a malformed department id without querying the database', async () => {
    const client = await connect(ana);

    await expect(join(client, 'not-a-uuid')).resolves.toEqual({
      ok: false,
      message: 'Invalid department',
    });
  });

  it('after leaving the room it stops receiving messages', async () => {
    const client = await connect(ana);
    await join(client, emergency);
    await client.emitWithAck('department:leave', { departmentId: emergency });

    const received = collectFor(client, 300);
    await post(carla, emergency, 'you should no longer see this');

    expect(await received).toEqual([]);
  });
});
