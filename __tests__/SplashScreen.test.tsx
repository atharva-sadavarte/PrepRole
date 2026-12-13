import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import SplashScreen from '../src/screens/SplashScreen';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({top: 0, bottom: 0, left: 0, right: 0}),
}));

jest.mock('react-native-linear-gradient', () => {
  const ReactLib = require('react');
  const {View} = require('react-native');
  return ({children, ...props}: any) =>
    ReactLib.createElement(View, props, children);
});

jest.mock('react-native-vector-icons/Ionicons', () => {
  const ReactLib = require('react');
  const {Text} = require('react-native');
  return ({name}: {name: string}) => ReactLib.createElement(Text, null, name);
});

jest.mock('react-native-vector-icons/MaterialCommunityIcons', () => 'Icon');
jest.mock('react-native-vector-icons/Feather', () => 'Icon');

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(() => Promise.resolve(null)),
  setItem: jest.fn(() => Promise.resolve()),
}));

describe('SplashScreen', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.clearAllMocks();
  });

  test('renders brand title, tagline, and mic icon', async () => {
    const onFinish = jest.fn();
    let tree!: ReactTestRenderer.ReactTestRenderer;

    await ReactTestRenderer.act(async () => {
      tree = ReactTestRenderer.create(<SplashScreen onFinish={onFinish} />);
    });

    const texts = tree.root
      .findAllByType(require('react-native').Text)
      .map(node => node.props.children);

    expect(texts).toContain('Prep');
    expect(texts).toContain('Role');
    expect(texts).toContain('Ace your next interview');
    expect(texts).toContain('mic');
    expect(onFinish).not.toHaveBeenCalled();

    await ReactTestRenderer.act(async () => {
      tree.unmount();
    });
  });

  test('calls onFinish after hold and exit animation complete', async () => {
    const onFinish = jest.fn();
    let tree!: ReactTestRenderer.ReactTestRenderer;

    await ReactTestRenderer.act(async () => {
      tree = ReactTestRenderer.create(<SplashScreen onFinish={onFinish} />);
    });

    await ReactTestRenderer.act(async () => {
      jest.advanceTimersByTime(1900);
    });
    expect(onFinish).not.toHaveBeenCalled();

    await ReactTestRenderer.act(async () => {
      jest.advanceTimersByTime(450);
    });
    expect(onFinish).toHaveBeenCalledTimes(1);

    await ReactTestRenderer.act(async () => {
      tree.unmount();
    });
  });

  test('does not call onFinish if unmounted early', async () => {
    const onFinish = jest.fn();
    let tree!: ReactTestRenderer.ReactTestRenderer;

    await ReactTestRenderer.act(async () => {
      tree = ReactTestRenderer.create(<SplashScreen onFinish={onFinish} />);
    });

    await ReactTestRenderer.act(async () => {
      jest.advanceTimersByTime(1000);
    });

    await ReactTestRenderer.act(async () => {
      tree.unmount();
    });

    await ReactTestRenderer.act(async () => {
      jest.advanceTimersByTime(2000);
    });

    expect(onFinish).not.toHaveBeenCalled();
  });
});
