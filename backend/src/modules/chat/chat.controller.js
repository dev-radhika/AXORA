import {
  deleteProjectMessage,
  listProjectMessages,
  sendProjectMessage,
} from './chat.service.js';

export function createChatController({ getIo }) {
  return {
    async list(req, res, next) {
      try {
        const result = await listProjectMessages({
          projectId: req.params.projectId,
          userId: req.user.id,
          ...req.validatedQuery,
        });
        return res.status(200).json(result);
      } catch (err) {
        return next(err);
      }
    },

    async send(req, res, next) {
      try {
        const { message, created } = await sendProjectMessage({
          projectId: req.params.projectId,
          userId: req.user.id,
          text: req.body.text,
          clientMessageId: req.body.clientMessageId,
          io: typeof getIo === 'function' ? getIo() : null,
        });
        return res.status(created ? 201 : 200).json({ data: message });
      } catch (err) {
        return next(err);
      }
    },

    async remove(req, res, next) {
      try {
        const updated = await deleteProjectMessage({
          messageId: req.params.messageId,
          userId: req.user.id,
          io: typeof getIo === 'function' ? getIo() : null,
        });
        return res.status(200).json({ data: updated });
      } catch (err) {
        return next(err);
      }
    },
  };
}
