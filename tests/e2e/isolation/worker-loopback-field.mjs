// Fixed input of the disposable Windows field package. The build inserts its
// call before each role's normal entry. There is no application tool or URL input.
import { Socket as RoleFieldSocket } from 'node:net';

export function checkFieldLoopback(family, makeSocket = () => new RoleFieldSocket()) {
  if (family !== 4 && family !== 6) throw new RangeError('Unexpected role field address family.');
  const host = family === 4 ? '127.0.0.1' : '::1';
  const port = 33444;
  return new Promise((resolve, reject) => {
    const socket = makeSocket();
    let denied = false;
    let failure;
    const fail = code => {
      failure ??= new Error('Loopback field ' + family + ': ' + code);
      socket.destroy();
    };
    const timer = setTimeout(() => fail('deadline'), 1800);
    socket.once('connect', () => fail('connected'));
    socket.on('error', error => {
      if ((error.code === 'EACCES' || error.code === 'EPERM') &&
          error.syscall === 'connect' && error.address === host && error.port === port) {
        denied = true;
        socket.destroy();
      } else {
        const known = ['ECONNREFUSED', 'ETIMEDOUT', 'EHOSTUNREACH', 'ENETUNREACH'];
        fail(known.includes(error.code) ? error.code : 'unconfirmed-error');
      }
    });
    socket.once('close', () => {
      clearTimeout(timer);
      if (failure) reject(failure);
      else if (denied) resolve();
      else reject(new Error('Loopback field ' + family + ': close without denial'));
    });
    try { socket.connect({ host, port, family, autoSelectFamily: false }); }
    catch { fail('connect-init'); }
  });
}

export async function verifyFieldWorkerLoopback() {
  await checkFieldLoopback(4);
  await checkFieldLoopback(6);
}
