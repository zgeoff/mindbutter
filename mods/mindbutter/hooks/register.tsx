import { createQueue } from './create-queue.ts';
import { formatNoticeFromList } from './format-notice-from-list.ts';
import { runCompaction } from './run-compaction.ts';
import type { ModOn, ModOptions } from './types.ts';

export function register(on: ModOn, options: ModOptions): void {
  const keyCommand = options['jevKeyCommand'];

  const memory = {
    notices: new Map<string, string>(),
    serialize: createQueue(),
    keyCommand: typeof keyCommand === 'string' ? keyCommand : '',
  };

  on('session.compact', ($, event, next) => runCompaction($, event, next, memory));

  on('ui.render', { component: 'UserMessage' }, ($, event, next) => {
    if (event.props.isExpanded) {
      return next(event);
    }

    const list = event.props.text
      .trim()
      .replace(/^<system-reminder>\n/u, '')
      .replace(/\n<\/system-reminder>$/u, '');

    const fromList = formatNoticeFromList(list);

    if (fromList === null) {
      return next(event);
    }

    const Text = $.ui.resolve(event).Text;

    return <Text dimColor>{memory.notices.get(list) ?? fromList}</Text>;
  });
}
