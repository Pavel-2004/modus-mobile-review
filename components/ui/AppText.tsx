import { theme } from '@/constants/Theme';
import { Text, TextProps } from 'react-native';

type Variant =
  | 'h1'
  | 'h2'
  | 'h3'
  | 'bodyLarge'
  | 'body'
  | 'bodySmall'
  | 'caption';

export function AppText({
  variant = 'body',
  style,
  children,
  ...props
}: TextProps & { variant?: Variant }) {
  return (
    <Text
      {...props}
      style={[
        theme.typography[variant],
        { color: theme.colors.textPrimary },
        style,
      ]}
    >
      {children}
    </Text>
  );
}
