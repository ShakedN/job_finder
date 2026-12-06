import { ConnectionStates, type Connection } from 'mongoose';
import { HealthService } from './health.service';

const serviceWith = (readyState: ConnectionStates) =>
  new HealthService({ readyState } as unknown as Connection);

describe('HealthService', () => {
  it('reports ok when the database is connected', () => {
    expect(serviceWith(ConnectionStates.connected).check()).toEqual({
      status: 'ok',
      db: 'up',
      uptime: expect.any(Number),
    });
  });

  it.each([ConnectionStates.disconnected, ConnectionStates.connecting])(
    'reports degraded when the connection state is %s',
    (state) => {
      expect(serviceWith(state).check()).toMatchObject({ status: 'degraded', db: 'down' });
    },
  );
});
