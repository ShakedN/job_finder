import { type ArgumentsHost, BadRequestException, Logger, NotFoundException } from '@nestjs/common';
import { AllExceptionsFilter } from './all-exceptions.filter';

function mockHost() {
  const json = jest.fn();
  const status = jest.fn().mockReturnValue({ json });
  const host = {
    switchToHttp: () => ({
      getRequest: () => ({ method: 'GET', url: '/api/x', originalUrl: '/api/x' }),
      getResponse: () => ({ status }),
    }),
  } as unknown as ArgumentsHost;
  return { host, status, json };
}

describe('AllExceptionsFilter', () => {
  const filter = new AllExceptionsFilter();

  beforeAll(() => jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined));
  afterAll(() => jest.restoreAllMocks());

  it('formats HttpExceptions with the consistent error shape', () => {
    const { host, status, json } = mockHost();
    filter.catch(new NotFoundException('Job not found'), host);

    expect(status).toHaveBeenCalledWith(404);
    expect(json).toHaveBeenCalledWith({
      statusCode: 404,
      error: 'Not Found',
      message: 'Job not found',
      path: '/api/x',
      timestamp: expect.any(String),
    });
  });

  it('keeps validation messages as an array', () => {
    const { host, json } = mockHost();
    filter.catch(
      new BadRequestException(['email must be an email', 'password is too short']),
      host,
    );

    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 400,
        error: 'Bad Request',
        message: ['email must be an email', 'password is too short'],
      }),
    );
  });

  it('hides details of unknown errors behind a generic 500', () => {
    const { host, status, json } = mockHost();
    filter.catch(new Error('connection string mongodb://secret@db leaked'), host);

    expect(status).toHaveBeenCalledWith(500);
    const body = json.mock.calls[0][0];
    expect(body).toEqual(
      expect.objectContaining({ statusCode: 500, message: 'Internal server error' }),
    );
    expect(JSON.stringify(body)).not.toMatch(/secret|stack|at /);
  });
});
