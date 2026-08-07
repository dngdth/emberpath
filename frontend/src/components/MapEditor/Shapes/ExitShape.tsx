import React from 'react';
import { Group, Rect, Text } from 'react-konva';
import { FloorPlanObject } from '../../../types/editor';

interface ExitShapeProps {
  object: FloorPlanObject;
  selected: boolean;
  commonProps: any;
}

export const ExitShape: React.FC<ExitShapeProps> = React.memo(({
  object,
  selected,
  commonProps,
}) => {
  const width = object.width || 80;
  const height = object.height || 40;
  const isDanger = object.nodeStatus === 'danger';
  const fill = isDanger ? '#ef4444' : (object.color || '#22c55e');
  const stroke = isDanger ? '#dc2626' : (selected ? '#3b82f6' : '#10b981');

  return (
    <Group {...commonProps}>
      <Rect
        width={width}
        height={height}
        fill={fill}
        cornerRadius={8}
        stroke={stroke}
        strokeWidth={isDanger ? 2.5 : 1.5}
        shadowColor={isDanger ? '#ef4444' : undefined}
        shadowBlur={isDanger ? 16 : 0}
        shadowOpacity={isDanger ? 0.9 : 0}
      />
      <Text
        text={isDanger ? `🚨 ${object.name || 'EXIT'} (CHÁY)` : (object.name || 'EXIT')}
        width={width}
        align="center"
        y={height / 2 - 6}
        fontStyle="bold"
        fontSize={11}
        fill="#ffffff"
      />
    </Group>
  );
});

ExitShape.displayName = 'ExitShape';
export default ExitShape;
