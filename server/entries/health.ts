import { healthHandler } from '../handlers';

export default {
  fetch(request: Request) {
    return healthHandler(request);
  },
};
