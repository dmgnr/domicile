import { Clock as Reading } from "./Clock";

import type { wallClock } from "./useNow";

type Props = {
  now?: typeof wallClock | undefined;
};

/** The date and time, told as `ClockOptionsContext` says. */
export const Clock = ({ now }: Props) => <Reading now={now} />;
