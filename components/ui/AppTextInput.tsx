import { theme } from '@/constants/Theme';
import { TextInput, TextInputProps } from 'react-native';

type Variant =
  | 'h1'
  | 'h2'
  | 'h3'
  | 'bodyLarge'
  | 'body'
  | 'bodySmall'
  | 'caption';

type AppTextInputProps = TextInputProps & { 
  variant?: Variant;
  inputRef?: React.Ref<TextInput>; // Custom ref for TextInput
};

export function AppTextInput({
  variant = 'body',
  style,
  children,
  inputRef, 
  ...props
}: AppTextInputProps) {
  return (
    <TextInput
      ref={inputRef} 
      {...props}
      style={[
        theme.typography[variant],
        { color: theme.colors.textPrimary },
        style,
      ]}
    >
      {children}
    </TextInput>
  );
}