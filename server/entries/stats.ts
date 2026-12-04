import { statsHandler } from '../handlers';

export default {
  fetch(request: Request) {
    return statsHandler(request);
  },
};
