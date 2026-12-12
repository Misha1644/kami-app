// Синяя кнопка ввода прямо над клавиатурой (iOS): у цифровой клавиатуры iPhone своей кнопки «Ввод» нет.
// Использование: <TextInput inputAccessoryViewID="id" …/> и рядом <KeyboardDone id="id" title="Проверить" onPress={…} />.
// На Android у клавиатуры уже есть кнопка ввода (onSubmitEditing), там ничего не рисуем.
import { registerStyles, surf } from '../theme';
import { InputAccessoryView, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { tr } from '../i18n';

export const DONE_BLUE = '#1E7BF2';

export default function KeyboardDone({ id, title, onPress, disabled }) {
  if (Platform.OS !== 'ios') return null;
  return (
    <InputAccessoryView nativeID={id}>
      <View style={styles.bar}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: !!disabled }}
          disabled={disabled}
          onPress={onPress}
          style={({ pressed }) => [styles.btn, disabled && { opacity: 0.45 }, pressed && { opacity: 0.8 }]}
        >
          <Text style={styles.text}>{title || tr('Ввести')} ⏎</Text>
        </Pressable>
      </View>
    </InputAccessoryView>
  );
}

let styles;
registerStyles(() => {
  styles = StyleSheet.create({
  bar: { backgroundColor: surf('#D1D5DB'), paddingHorizontal: 8, paddingVertical: 6, alignItems: 'flex-end' },
  btn: { minHeight: 44, minWidth: 140, paddingHorizontal: 22, borderRadius: 10, backgroundColor: DONE_BLUE, alignItems: 'center', justifyContent: 'center' },
  text: { color: '#FFFFFF', fontSize: 17, fontWeight: '800' },
});
});
