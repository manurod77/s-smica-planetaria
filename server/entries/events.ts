import { eventsHandler } from '../handlers';

export default {
  fetch(request: Request) {
    return eventsHandler(request);
  },
};
