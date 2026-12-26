import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import { KidsHome } from "../components/KidsHome";
import type { LearnStackParamList } from "../navigation/types";

export function KidsScreen({ navigation }: NativeStackScreenProps<LearnStackParamList, "Kids">) {
  return <KidsHome onOpen={(surah) => navigation.navigate("KidsReader", { surah })} />;
}
