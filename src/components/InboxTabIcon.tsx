import React from 'react';
import Svg, { Path } from 'react-native-svg';

export interface InboxTabIconProps {
  size?: number;
  color?: string;
  style?: any;
}

export const InboxTabIcon: React.FC<InboxTabIconProps> = ({
  size = 28,
  color = '#ffffff',
  style,
}) => {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" style={style}>
      {/* Outer inbox tray frame */}
      <Path
        d="M7.2 4.5H16.8C17.6 4.5 18.3 5 18.6 5.7L21.3 11.6C21.4 11.9 21.5 12.2 21.5 12.5V17.5C21.5 18.9 20.4 20 19 20H5C3.6 20 2.5 18.9 2.5 17.5V12.5C2.5 12.2 2.6 11.9 2.7 11.6L5.4 5.7C5.7 5 6.4 4.5 7.2 4.5Z"
        stroke={color}
        strokeWidth={2.1}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Middle divider with central tray notch */}
      <Path
        d="M2.6 12.2H7.8C8.3 12.2 8.7 12.5 8.9 12.9L9.5 14.2C9.7 14.7 10.2 15 10.7 15H13.3C13.8 15 14.3 14.7 14.5 14.2L15.1 12.9C15.3 12.5 15.7 12.2 16.2 12.2H21.4"
        stroke={color}
        strokeWidth={2.1}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
};

export default InboxTabIcon;
