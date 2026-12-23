(() => {
  'use strict';

  const MEMORY_IDLE_TIMEOUT_MS = 5000;
  const MEMORY_REVEAL_DURATION_MS = 1800;

  const MEMORY_CONFIG = {
    idleTimeoutMs: MEMORY_IDLE_TIMEOUT_MS,
    revealDurationMs: MEMORY_REVEAL_DURATION_MS,
    dissolveDurationMs: 650,

    cta: {
      buttonText: '✧ View Memory ✧',
      subtitle: 'Somewhere in this universe, your memories are waiting.',
      nextButtonText: 'View Another Memory →',
      finalButtonText: 'Watch Your Final Memory ✧'
    },

    memories: [
      {
        id: 1,
        filename: '52413.bin',
        src: 'assets/vault/52413.bin',
        type: 'image',
        label: 'Memory 01',
        caption: 'Some moments are forever.',
        alt: 'Ayesha birthday memory 01'
      },
      {
        id: 2,
        filename: '52423.bin',
        src: 'assets/vault/52423.bin',
        type: 'image',
        label: 'Memory 02',
        caption: 'Another little piece of your universe.',
        alt: 'Ayesha birthday memory 02'
      },
      {
        id: 3,
        filename: '52424.bin',
        src: 'assets/vault/52424.bin',
        type: 'image',
        label: 'Memory 03',
        caption: 'Some moments are forever.',
        alt: 'Ayesha birthday memory 03'
      },
      {
        id: 4,
        filename: '52436.bin',
        src: 'assets/vault/52436.bin',
        type: 'image',
        label: 'Memory 04',
        caption: 'Another little piece of your universe.',
        alt: 'Ayesha birthday memory 04'
      },
      {
        id: 5,
        filename: '52442.bin',
        src: 'assets/vault/52442.bin',
        type: 'image',
        label: 'Memory 05',
        caption: 'Some moments are forever.',
        alt: 'Ayesha birthday memory 05'
      },
      {
        id: 6,
        filename: '52336.bin',
        src: 'assets/vault/52336.bin',
        type: 'image',
        label: 'Memory 06',
        caption: 'Another little piece of your universe.',
        alt: 'Ayesha birthday memory 06'
      },
      {
        id: 7,
        filename: '52347.bin',
        src: 'assets/vault/52347.bin',
        type: 'image',
        label: 'Memory 07',
        caption: 'Some moments are forever.',
        alt: 'Ayesha birthday memory 07'
      },
      {
        id: 8,
        filename: '52346.bin',
        src: 'assets/vault/52346.bin',
        type: 'image',
        label: 'Memory 08',
        caption: 'Another little piece of your universe.',
        alt: 'Ayesha birthday memory 08'
      },
      {
        id: 9,
        filename: '52361.bin',
        src: 'assets/vault/52361.bin',
        type: 'image',
        label: 'Memory 09',
        caption: 'Another little piece of your universe.',
        alt: 'Ayesha birthday memory 09'
      }
    ],

    finalVideo: {
      filename: '1000001581.bin',
      src: 'assets/vault/1000001581.bin',
      type: 'video/mp4',
      label: 'Final Memory',
      caption: 'The last chapter of this journey.'
    }
  };

  window.MEMORY_CONFIG = MEMORY_CONFIG;
  window.MEMORY_IDLE_TIMEOUT_MS = MEMORY_IDLE_TIMEOUT_MS;
})();
