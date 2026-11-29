/** Image classification is not connected to a provider yet. Preserve manual categories. */
export async function categorizeGoods() {
  return { category: 'UNKNOWN', confidence: 0, rawResponse: { reason: 'Manual review required; image classification is unavailable' } };
}
export default { categorizeGoods };
