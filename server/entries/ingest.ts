import { ingestHandler } from '../handlers';

export default {
  fetch(request: Request) {
    return ingestHandler(request);
  },
};
