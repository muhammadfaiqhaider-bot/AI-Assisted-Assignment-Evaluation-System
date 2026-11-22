function createAiAdapter(providerAdapter) {
  if (!providerAdapter || typeof providerAdapter.evaluate !== 'function') {
    throw new TypeError('An evaluation provider adapter is required.');
  }

  return {
    provider: providerAdapter.provider || 'unknown',
    model: providerAdapter.model || 'unknown',

    evaluate(input) {
      return providerAdapter.evaluate(input);
    },
  };
}

module.exports = {
  createAiAdapter,
};
