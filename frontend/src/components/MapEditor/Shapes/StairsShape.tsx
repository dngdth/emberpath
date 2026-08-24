import React from 'react';
import { Group, Rect, Text } from 'react-konva';
import { FloorPlanObject } from '../../../types/editor';
import { StairsSymbol } from '../StairsSymbol';

interface StairsShapeProps {
  object: FloorPlanObject;
  selected: boolean;
  isDark: boolean;
  active?: boolean;
  commonProps: any;
}

export const StairsShape: React.FC<StairsShapeProps> = React.memo(({
  object,
  selected,
  isDark,
  active = false,
  commonProps,
}) => {
  const width = object.width || 80;
  const height = object.height || 80;
  const isDanger = object.nodeStatus === 'danger';
  const stairStrokeColor = isDanger ? '#ef4444' : active ? '#10b981' : selected ? '#3b82f6' : '#475569';
  const fill = isDanger ? '#fca5a5' : object.color || '#cbd5e1';

  return (
    <Group {...commonProps}>
      <Rect
        width={width}
        height={height}
        fill={fill}
        stroke={stairStrokeColor}
        strokeWidth={isDanger ? 2.5 : 1.5}
        cornerRadius={8}
        shadowColor={isDanger ? '#ef4444' : active ? '#10b981' : undefined}
        shadowBlur={isDanger ? 16 : active ? 16 : 0}
        shadowOpacity={isDanger ? 0.9 : active ? 0.9 : 0}
      />
      <StairsSymbol width={width} height={height} strokeColor={stairStrokeColor} strokeWidth={1.5} isDashed={false} />
      {object.target_floor_id && (
        <Group x={width / 2 - 25} y={height - 16}>
          <Rect
            width={50}
            height={12}
            fill={isDark ? 'rgba(15, 23, 42, 0.85)' : 'rgba(255, 255, 255, 0.85)'}
            cornerRadius={3}
            stroke={isDark ? '#38bdf8' : '#2563eb'}
            strokeWidth={0.5}
          />
          <Text
            text={`F ${object.target_floor_id}`}
            width={50}
            align="center"
            y={2.5}
            fontSize={7}
            fontStyle="bold"
            fill={isDark ? '#38bdf8' : '#2563eb'}
          />
        </Group>
      )}
    </Group>
  );
});

StairsShape.displayName = 'StairsShape';
export default StairsShape;
