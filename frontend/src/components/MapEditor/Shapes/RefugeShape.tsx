import React from 'react';
import { Group, Rect, Text, Circle } from 'react-konva';
import { FloorPlanObject } from '../../../types/editor';

interface RefugeShapeProps {
  object: FloorPlanObject;
  selected: boolean;
  commonProps: any;
}

export const RefugeShape: React.FC<RefugeShapeProps> = React.memo(({
  object,
  selected,
  commonProps,
}) => {
  const width = object.width || 80;
  const height = object.height || 40;
  const isDanger = object.nodeStatus === 'danger';
  const fill = isDanger ? '#ef4444' : (object.color || '#a855f7');
  const stroke = isDanger ? '#dc2626' : (selected ? '#3b82f6' : '#9333ea');
  const glowColor = isDanger ? '#ef4444' : '#c084fc';

  return (
    <Group {...commonProps}>
      {/* Outer Glowing Border */}
      <Rect
        width={width + 4}
        height={height + 4}
        x={-2}
        y={-2}
        cornerRadius={10}
        stroke={glowColor}
        strokeWidth={1}
        opacity={0.6}
      />

      {/* Main Base Card */}
      <Rect
        width={width}
        height={height}
        fill={fill}
        cornerRadius={8}
        stroke={stroke}
        strokeWidth={selected ? 2.5 : 1.5}
        shadowColor={isDanger ? '#ef4444' : '#a855f7'}
        shadowBlur={selected ? 15 : 8}
        shadowOpacity={0.8}
      />

      {/* LED Beacon Circle */}
      <Circle
        x={12}
        y={height / 2}
        radius={5}
        fill={isDanger ? '#fca5a5' : '#f0abfc'}
        stroke="#ffffff"
        strokeWidth={1}
      />

      {/* Label Text */}
      <Text
        text={isDanger ? `🚨 ${object.name || 'REFUGE'}` : (object.name || 'REFUGE')}
        x={16}
        width={width - 20}
        align="center"
        y={height / 2 - 6}
        fontStyle="bold"
        fontSize={11}
        fill="#ffffff"
      />
    </Group>
  );
});

RefugeShape.displayName = 'RefugeShape';
export default RefugeShape;
