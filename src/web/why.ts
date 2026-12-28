/** The lane's reasons for a refusal, in words. */
export const WHY: Record<string, string> = {
  LaneNeedsPass: 'No pass, no buy',
  BadProof: 'This proof was made for another buyer',
  PassAlreadyUsed: 'This pass has already bought',
  StillResting: 'This pass was taken less than an hour ago',
  CrowdTooSmall: 'Too few passes to hide among',
  TooMuch: 'Over the limit for one pass',
};
