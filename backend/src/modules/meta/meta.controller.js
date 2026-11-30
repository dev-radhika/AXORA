import { SHARED_ENUMS } from '../../shared/enums.js';

export function createMetaController({ config }) {
  return {
    getMeta(_req, res) {
      res.status(200).json({
        data: {
          enums: SHARED_ENUMS,
          policies: {
            termsVersion: config.TERMS_VERSION,
            privacyVersion: config.PRIVACY_VERSION,
          },
        },
      });
    },
  };
}
